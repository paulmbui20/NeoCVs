<?php
require __DIR__.'/../app/boot.php';
$p=is_string($_GET['p']??null)?$_GET['p']:'app';
$uid=$_SESSION['uid']??0; $err='';
$guest=in_array($p,['login','register'],true);
if($_SERVER['REQUEST_METHOD']==='POST'){
 if(!hash_equals($_SESSION['csrf'],in('csrf'))){http_response_code(403);exit('Session expired. Reload the page.');}
 if($p==='logout'){$_SESSION=[];session_destroy();go('login');}
 if($p==='save'&&$uid){
  if(strlen(in('data'))>200000){http_response_code(413);exit;}
  $json=json_encode(clean(json_decode(in('data'),true)),JSON_UNESCAPED_UNICODE|JSON_INVALID_UTF8_SUBSTITUTE);
  q('INSERT INTO cvs(user_id,data) VALUES(?,?) ON DUPLICATE KEY UPDATE data=?',[$uid,$json,$json]);
  http_response_code(204);exit;
 }
 if($guest){
  $email=strtolower(trim(in('email')));$pw=in('password');
  $ip=hash('sha256','ip'.$_SERVER['REMOTE_ADDR']);$ek=hash('sha256','em'.$email);
  q('DELETE FROM attempts WHERE at < NOW() - INTERVAL 15 MINUTE');
  if(q('SELECT COUNT(*) n FROM attempts WHERE k IN(?,?)',[$ip,$ek])->fetch()['n']>=10) $err='Too many attempts. Try again in 15 minutes.';
  elseif(!filter_var($email,FILTER_VALIDATE_EMAIL)||strlen($email)>190||strlen($pw)<10||strlen($pw)>72) $err='Enter a valid email and a password of 10 to 72 characters.';
  else{
   $id=0;
   if($p==='register'){
    q('INSERT INTO attempts(k) VALUES(?)',[$ip]);
    try{q('INSERT INTO users(email,pass) VALUES(?,?)',[$email,password_hash($pw,PASSWORD_DEFAULT)]);
     $id=(int)q('SELECT id FROM users WHERE email=?',[$email])->fetch()['id'];}
    catch(PDOException $x){$err='Could not create that account. Try logging in.';}
   }else{
    $u=q('SELECT id,pass FROM users WHERE email=?',[$email])->fetch();
    if(!$u) password_hash($pw,PASSWORD_DEFAULT); // evens out timing
    if($u&&password_verify($pw,$u['pass'])) $id=(int)$u['id'];
    else{q('INSERT INTO attempts(k) VALUES(?),(?)',[$ip,$ek]);$err='Wrong email or password.';}
   }
   if($id){session_regenerate_id(true);$_SESSION['uid']=$id;$_SESSION['csrf']=bin2hex(random_bytes(32));go('app');}
  }
 }
}
if(!$uid&&!$guest) go('login');
if($uid&&$p!=='print'&&$p!=='app') go('app');
$cv=$uid?json_decode(q('SELECT data FROM cvs WHERE user_id=?',[$uid])->fetch()['data']??'[]',true):[];
$csrf=e($_SESSION['csrf']);
?><!doctype html>
<html lang="en-KE"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title><?= $p==='print'?e(($cv['Personal details'][0]['Full name']??'').' CV'):'Neocvs' ?></title>
<link rel="stylesheet" href="assets/app.css"><script src="assets/jquery.min.js" defer></script><script src="assets/app.js" defer></script></head>
<body>
<a href="#main" class="sr-only focus:not-sr-only">Skip to content</a>
<header class="bar print:hidden">
 <span class="flex items-center gap-2 text-xl font-bold"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 21V3l16 18V3"/></svg>Neocvs</span>
<?php if($uid): ?><form method="post" action="?p=logout"><input type="hidden" name="csrf" value="<?= $csrf ?>"><button class="btn">Log out</button></form><?php endif ?>
</header>
<main id="main" class="mx-auto max-w-3xl p-4 sm:p-8 print:p-0">
<?php if($guest): $reg=$p==='register'; ?>
<h1 class="h1"><?= $reg?'Create your account':'Log in' ?></h1>
<p class="mb-6 text-zinc-400">Build a CV for your next job application in Kenya.</p>
<?php if($err): ?><p role="alert" class="mb-4 border border-red-400 p-3 text-red-300"><?= e($err) ?></p><?php endif ?>
<form method="post" class="max-w-sm space-y-4">
 <input type="hidden" name="csrf" value="<?= $csrf ?>">
 <label class="block">Email<input class="field" type="email" name="email" autocomplete="email" required></label>
 <label class="block">Password (10 characters or more)<input class="field" type="password" name="password" minlength="10" maxlength="72" autocomplete="<?= $reg?'new':'current' ?>-password" required></label>
 <button class="btn btn-main"><?= $reg?'Create account':'Log in' ?></button>
</form>
<p class="mt-6"><a class="underline" href="?p=<?= $reg?'login':'register' ?>"><?= $reg?'I already have an account':'Create an account' ?></a></p>
<?php elseif($p==='print'): ?>
<nav class="mb-6 flex gap-3 print:hidden"><a class="btn" href="?p=app">Back to editor</a><button id="print" class="btn btn-main">Save as PDF</button></nav>
<article class="sheet">
<?php $me=$cv['Personal details'][0]??[]; ?>
<h1 class="text-3xl font-bold"><?= e($me['Full name']??'') ?></h1>
<p><?= e(implode(' | ',array_filter(array_slice(array_values($me),1),'strlen'))) ?></p>
<?php foreach(SPEC as $s=>[$many,$fields]): if($s==='Personal details'||!array_filter($cv[$s]??[],fn($r)=>implode('',$r)!=='')) continue; ?>
 <h2 class="mt-5 mb-2 border-b border-black text-lg font-bold"><?= e($s) ?></h2>
 <?php foreach($cv[$s] as $r): ?><div class="mb-3 break-inside-avoid">
  <?php foreach($r as $f=>$v): if($v==='') continue; ?><p class="whitespace-pre-line"><?php if(count($r)>1): ?><b><?= e($f) ?>:</b> <?php endif ?><?= e($v) ?></p><?php endforeach ?>
 </div><?php endforeach; endforeach ?>
</article>
<?php else: ?>
<h1 class="h1">Your CV</h1>
<p id="status" role="status" class="mb-4 min-h-6"></p>
<form id="cv" data-csrf="<?= $csrf ?>" data-spec="<?= e(json_encode(SPEC)) ?>" data-cv="<?= e(json_encode($cv)) ?>"></form>
<div class="mt-6 flex gap-3"><button id="save" class="btn">Save</button><a id="preview" class="btn btn-main" href="?p=print">Preview and download</a></div>
<noscript><p role="alert">Turn on JavaScript to edit your CV.</p></noscript>
<?php endif ?>
</main></body></html>
