<?php
require __DIR__.'/../app/boot.php';
$p = is_string($_GET['p'] ?? null) ? $_GET['p'] : 'app';
$uid = $_SESSION['uid'] ?? 0;
$err = '';
$guest = in_array($p, ['login', 'register'], true);
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (! hash_equals($_SESSION['csrf'], in('csrf'))) {
        http_response_code(403);
        exit('Session expired. Reload the page.');
    }
    if ($p === 'logout') {
        $_SESSION = [];
        session_destroy();
        go('login');
    }
    if ($p === 'save' && $uid) {
        header('Content-Type: application/json; charset=utf-8');
        $payload = in('data');
        if (strlen($payload) > 200000) {
            http_response_code(413);
            echo json_encode(['errors' => ['CV data is too large.']]);
            exit;
        }
        try {
            if (! str_starts_with(ltrim($payload), '{')) {
                throw new InvalidArgumentException('CV data must be an object.');
            }
            $submitted = json_decode($payload, true, 32, JSON_THROW_ON_ERROR);
            $cleanCv = clean($submitted);
        } catch (JsonException|InvalidArgumentException $x) {
            http_response_code(422);
            echo json_encode(['errors' => [$x->getMessage()]]);
            exit;
        }
        $errors = cvErrors($cleanCv);
        if ($errors) {
            http_response_code(422);
            echo json_encode(['errors' => $errors], JSON_UNESCAPED_UNICODE);
            exit;
        }
        $json = json_encode($cleanCv, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
        q('INSERT INTO cvs(user_id,data) VALUES(?,?) ON DUPLICATE KEY UPDATE data=?', [$uid, $json, $json]);
        http_response_code(204);
        exit;
    }
    if ($guest) {
        $email = strtolower(trim(in('email')));
        $pw = in('password');
        $ip = hash('sha256', 'ip'.$_SERVER['REMOTE_ADDR']);
        $ek = hash('sha256', 'em'.$email);
        q('DELETE FROM attempts WHERE at < NOW() - INTERVAL 15 MINUTE');
        if (q('SELECT COUNT(*) n FROM attempts WHERE k IN(?,?)', [$ip, $ek])->fetch()['n'] >= 10) {
            $err = 'Too many attempts. Try again in 15 minutes.';
        } elseif (! filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 190 || strlen($pw) < 10 || strlen($pw) > 72) {
            $err = 'Enter a valid email and a password of 10 to 72 characters.';
        } else {
            $id = 0;
            if ($p === 'register') {
                q('INSERT INTO attempts(k) VALUES(?)', [$ip]);
                try {
                    q('INSERT INTO users(email,pass) VALUES(?,?)', [$email, password_hash($pw, PASSWORD_DEFAULT)]);
                    $id = (int) q('SELECT id FROM users WHERE email=?', [$email])->fetch()['id'];
                } catch (PDOException $x) {
                    $err = 'Could not create that account. Try logging in.';
                }
            } else {
                $u = q('SELECT id,pass FROM users WHERE email=?', [$email])->fetch();
                if (! $u) {
                    password_hash($pw, PASSWORD_DEFAULT);
                } // evens out timing
                if ($u && password_verify($pw, $u['pass'])) {
                    $id = (int) $u['id'];
                } else {
                    q('INSERT INTO attempts(k) VALUES(?),(?)', [$ip, $ek]);
                    $err = 'Wrong email or password.';
                }
            }
            if ($id) {
                session_regenerate_id(true);
                $_SESSION['uid'] = $id;
                $_SESSION['csrf'] = bin2hex(random_bytes(32));
                go('app');
            }
        }
    }
}
if (! $uid && ! $guest) {
    go('login');
}
if ($uid && $p !== 'print' && $p !== 'app') {
    go('app');
}
$stored = $uid ? json_decode(q('SELECT data FROM cvs WHERE user_id=?', [$uid])->fetch()['data'] ?? '[]', true, 32, JSON_THROW_ON_ERROR) : [];
$cv = $uid ? clean($stored) : [];
$csrf = e($_SESSION['csrf']);
?><!doctype html>
<html lang="en-KE">

<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title><?= $p === 'print' ? e(($cv['Personal details'][0]['Full name'] ?? '').' CV') : 'Neocvs' ?></title>
    <link rel="stylesheet" href="assets/sweetalert2.min.css">
    <link rel="stylesheet" href="assets/app.css">
    <script src="assets/jquery.min.js" defer></script>
    <script src="assets/sweetalert2.all.min.js" defer></script>
    <script src="assets/app.js" defer></script>
</head>

<body>
    <a href="#main" class="sr-only focus:not-sr-only">Skip to content</a>
    <header class="bar print:hidden">
        <span class="flex items-center gap-2 text-xl font-bold"><svg width="24" height="24" viewBox="0 0 24 24"
                fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <path d="M4 21V3l16 18V3" />
            </svg>Neocvs</span>
        <?php if ($uid) { ?>
            <form method="post" action="?p=logout"><input type="hidden" name="csrf" value="<?= $csrf ?>"><button
                    class="btn">Log out</button></form><?php } ?>
    </header>
    <main id="main" class="mx-auto <?= $p === 'print' ? 'max-w-4xl' : 'max-w-7xl' ?> p-4 sm:p-8 print:p-0">
        <?php if ($guest) {
            $reg = $p === 'register'; ?>
            <h1 class="h1"><?= $reg ? 'Create your account' : 'Log in' ?></h1>
            <p class="mb-6 text-slate-600">Build a CV for your next job application in Kenya.</p>
            <?php if ($err) { ?>
                <p role="alert" class="mb-4 border border-red-300 bg-red-50 p-3 text-red-800"><?= e($err) ?></p><?php } ?>
            <form method="post" class="max-w-sm space-y-4">
                <input type="hidden" name="csrf" value="<?= $csrf ?>">
                <label class="block text-sm font-semibold text-slate-800">Email<input class="field" type="email" name="email" autocomplete="email"
                        required></label>
                <label class="block text-sm font-semibold text-slate-800">Password (10 characters or more)<input class="field" type="password" name="password"
                        minlength="10" maxlength="72" autocomplete="<?= $reg ? 'new' : 'current' ?>-password"
                        required></label>
                <button class="btn btn-primary w-full"><?= $reg ? 'Create account' : 'Log in' ?></button>
            </form>
            <p class="mt-6"><a class="underline"
                    href="?p=<?= $reg ? 'login' : 'register' ?>"><?= $reg ? 'I already have an account' : 'Create an account' ?></a>
            </p>
        <?php } elseif ($p === 'print') { ?>
            <nav class="mb-6 flex flex-wrap gap-3 print:hidden"><a class="btn" href="?p=app">Back to editor</a><button id="print"
                    class="btn btn-primary">Save as PDF</button></nav>
            <article class="sheet">
                <?php $me = $cv['Personal details'][0] ?? []; ?>
                <h1 class="text-3xl font-bold"><?= e($me['Full name'] ?? '') ?></h1>
                <p><?= e(implode(' | ', array_filter(array_slice(array_values($me), 1), 'strlen'))) ?></p>
                <?php foreach (SPEC as $s => [$many, $fields]) {
                    if ($s === 'Personal details' || ! array_filter($cv[$s] ?? [], fn ($r) => implode('', $r) !== '')) {
                        continue;
                    } ?>
                    <h2 class="mt-5 mb-2 border-b border-black text-lg font-bold"><?= e($s) ?></h2>
                    <?php foreach ($cv[$s] as $r) { ?>
                        <div class="mb-3 break-inside-avoid">
                            <?php foreach ($r as $f => $v) {
                                if ($v === '') {
                                    continue;
                                } ?>
                                <p class="whitespace-pre-line"><?php if (count($r) > 1) { ?><b><?= e($f) ?>:</b>
                                    <?php } ?>                 <?= e($v) ?>
                                </p><?php } ?>
                        </div><?php }
                    } ?>
            </article>
        <?php } else { ?>
            <div class="editor-heading">
                <div>
                    <p class="eyebrow">CV builder</p>
                    <h1 class="h1">Create your CV</h1>
                    <p class="intro">Add the essentials, then shape the details for the role you want.</p>
                </div>
                <div class="heading-actions">
                    <div class="completion-card">
                        <div class="completion-label"><span>Profile progress</span><strong id="completion-label">0%</strong>
                        </div>
                        <div id="completion-track" class="completion-track" role="progressbar" aria-label="CV completion"
                            aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span id="completion-fill"></span></div>
                    </div>
                    <a id="preview" class="btn btn-primary" href="?p=print">Preview &amp; download</a>
                </div>
            </div>
            <p id="status" role="status" aria-live="polite" class="save-status"></p>
            <div class="editor-layout">
                <div class="editor-main">
                    <nav id="section-tabs" class="section-tabs" role="tablist" aria-label="CV sections"
                        aria-orientation="vertical"></nav>
                    <div id="section-panels" class="section-panels"></div>
                </div>
                <aside id="preview-pane" class="preview-pane" aria-labelledby="preview-title">
                    <div class="preview-heading">
                        <div>
                            <p class="eyebrow">Live preview</p>
                            <h2 id="preview-title">Your CV</h2>
                        </div><span id="preview-state" class="preview-state">Saved</span>
                    </div>
                    <div id="live-preview" class="live-preview" aria-live="polite"></div>
                    <a class="preview-download" href="?p=print">Open print-ready preview <span
                            aria-hidden="true">→</span></a>
                </aside>
            </div>
            <div id="cv-data" data-csrf="<?= $csrf ?>" data-spec="<?= e(json_encode(SPEC)) ?>"
                data-cv="<?= e(json_encode($cv)) ?>" hidden></div>
            <noscript>
                <p role="alert">Turn on JavaScript to edit your CV.</p>
            </noscript>
        <?php } ?>
    </main>
</body>

</html>