<?php

declare(strict_types=1);
ini_set('display_errors', '0');
$https = ! empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off';
header("Content-Security-Policy: default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin');
header('Cache-Control: no-store');
if ($https) {
    header('Strict-Transport-Security: max-age=31536000');
}
ini_set('session.use_strict_mode', '1');
session_name('neocv');
session_set_cookie_params(['path' => '/', 'httponly' => true, 'samesite' => 'Strict', 'secure' => $https]);
session_start();
if (isset($_SESSION['uid']) && time() - ($_SESSION['seen'] ?? time()) > 3600) {
    $_SESSION = [];
}
$_SESSION['seen'] = time();
$_SESSION['csrf'] ??= bin2hex(random_bytes(32));

// section => [repeatable, fields]
const SPEC = [
    'Personal details' => [false, ['Full name', 'Job title', 'Email', 'Phone', 'Location', 'LinkedIn URL', 'GitHub URL']],
    'Profile' => [false, ['Summary']],
    'Experience' => [true, ['Job title', 'Employer', 'Start (MM/YYYY)', 'End (MM/YYYY)', 'I currently work here', 'Location', 'Achievements']],
    'Education' => [true, ['Institution', 'Qualification / Degree', 'Field of study', 'Grade', 'Start year', 'End year', 'Currently studying']],
    'Skills' => [false, ['Technical skills', 'Soft skills']],
    'Languages' => [true, ['Language', 'Proficiency']],
    'Certifications & training' => [true, ['Certification name', 'Issuing organisation', 'Date obtained', 'Certificate number']],
    'Professional memberships' => [true, ['Professional body', 'Membership type', 'Membership/Registration number', 'Date acquired', 'Date renewed', 'Next renewal/expiry date']],
    'Referees' => [true, ['Name', 'Position', 'Organisation', 'Phone or email']],
];
function q(string $sql, array $a = []): PDOStatement
{
    static $db;
    if (! $db) {
        $c = require __DIR__.'/config.php';
        $db = new PDO($c['dsn'], $c['user'], $c['pass'], [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_EMULATE_PREPARES => false, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
    }
    $s = $db->prepare($sql);
    $s->execute($a);

    return $s;
}
function e(string $s): string
{
    return htmlspecialchars($s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}
function in(string $k): string
{
    return is_string($_POST[$k] ?? null) ? $_POST[$k] : '';
}
function go(string $p): never
{
    header("Location: ?p=$p");
    exit;
}
function clean(mixed $in): array
{
    if (! is_array($in)) {
        throw new InvalidArgumentException('CV data must be an object.');
    }
    $out = [];
    foreach (SPEC as $s => [$many,$fields]) {
        $section = $in[$s] ?? [];
        if (! is_array($section)) {
            throw new InvalidArgumentException('CV sections must contain entries.');
        }
        $rows = array_values($section);
        if (count($rows) > ($many ? 15 : 1)) {
            throw new InvalidArgumentException('Each section can contain at most 15 entries.');
        }
        foreach ($rows as $r) {
            if (! is_array($r)) {
                throw new InvalidArgumentException('CV entries must be objects.');
            }
            $cleanRow = [];
            foreach ($fields as $f) {
                $v = $r[$f] ?? '';
                if (! is_string($v)) {
                    throw new InvalidArgumentException('CV fields must be text.');
                }
                $v = trim($v);
                if (mb_strlen($v) > 2000) {
                    throw new InvalidArgumentException('CV fields cannot exceed 2,000 characters.');
                }
                $cleanRow[$f] = $v;
            }
            if (implode('', $cleanRow) !== '') {
                $out[$s][] = $cleanRow;
            }
        }
    }

    return $out;
}
function cvErrors(array $cv): array
{
    $errors = [];
    $add = static function (string $section, int $row, string $field, string $message) use (&$errors): void {
        $errors[] = $section.($row > 0 ? ' entry '.$row : '').': '.$field.' '.$message;
    };
    $me = $cv['Personal details'][0] ?? [];
    $email = $me['Email'] ?? '';
    if ($email !== '' && (! filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 190)) {
        $add('Personal details', 0, 'Email', 'must be a valid email address.');
    }
    $phonePattern = '/^\+?[0-9][0-9\s().-]{5,24}$/';
    $phone = $me['Phone'] ?? '';
    if ($phone !== '' && (! preg_match($phonePattern, $phone) || preg_match_all('/[0-9]/', $phone) > 15 || preg_match_all('/[0-9]/', $phone) < 7)) {
        $add('Personal details', 0, 'Phone', 'must contain 7 to 15 digits and only phone-number characters.');
    }
    foreach (['LinkedIn URL', 'GitHub URL'] as $field) {
        $url = $me[$field] ?? '';
        if ($url !== '' && (! filter_var($url, FILTER_VALIDATE_URL) || strtolower((string) parse_url($url, PHP_URL_SCHEME)) !== 'https' || parse_url($url, PHP_URL_USER) !== null)) {
            $add('Personal details', 0, $field, 'must be a valid HTTPS URL.');
        }
    }
    $monthValue = static function (string $value): ?int {
        if (! preg_match('/^(0[1-9]|1[0-2])\/([0-9]{4})$/', $value, $m)) {
            return null;
        }
        if ((int) $m[2] < 1900 || (int) $m[2] > (int) date('Y') + 10) {
            return null;
        }

        return (int) $m[2] * 12 + (int) $m[1];
    };
    $dateValue = static function (string $value): ?DateTimeImmutable {
        $date = DateTimeImmutable::createFromFormat('!Y-m-d', $value);
        $issues = DateTimeImmutable::getLastErrors();

        return $date && ($issues === false || $issues['warning_count'] === 0 && $issues['error_count'] === 0) && $date->format('Y-m-d') === $value ? $date : null;
    };
    foreach ($cv['Experience'] ?? [] as $i => $r) {
        $row = $i + 1;
        $start = $r['Start (MM/YYYY)'] ?? '';
        $end = $r['End (MM/YYYY)'] ?? '';
        $current = $r['I currently work here'] ?? '';
        if ($current !== '' && $current !== 'Yes') {
            $add('Experience', $row, 'I currently work here', 'has an invalid value.');
        }
        $hasContent = implode('', $r) !== '';
        if (! $hasContent) {
            continue;
        }
        if (($r['Job title'] ?? '') === '') {
            $add('Experience', $row, 'Job title', 'is required.');
        }
        if (($r['Employer'] ?? '') === '') {
            $add('Experience', $row, 'Employer', 'is required.');
        }
        $startMonth = $monthValue($start);
        $endMonth = $monthValue($end);
        if ($startMonth === null) {
            $add('Experience', $row, 'Start (MM/YYYY)', 'must use MM/YYYY.');
        }
        if ($current === 'Yes' && $end !== '') {
            $add('Experience', $row, 'End (MM/YYYY)', 'must be blank when you currently work here.');
        } elseif ($current !== 'Yes' && $endMonth === null) {
            $add('Experience', $row, 'End (MM/YYYY)', 'must use MM/YYYY unless you currently work here.');
        } elseif ($startMonth !== null && $endMonth !== null && $endMonth < $startMonth) {
            $add('Experience', $row, 'End (MM/YYYY)', 'cannot be before the start date.');
        }
    }
    foreach ($cv['Education'] ?? [] as $i => $r) {
        $row = $i + 1;
        $start = $r['Start year'] ?? '';
        $end = $r['End year'] ?? '';
        $current = $r['Currently studying'] ?? '';
        if ($current !== '' && $current !== 'Yes') {
            $add('Education', $row, 'Currently studying', 'has an invalid value.');
        }
        if (implode('', $r) === '') {
            continue;
        }
        if (($r['Institution'] ?? '') === '') {
            $add('Education', $row, 'Institution', 'is required.');
        }
        if (($r['Qualification / Degree'] ?? '') === '') {
            $add('Education', $row, 'Qualification / Degree', 'is required.');
        }
        $yearValid = static fn (string $v): bool => preg_match('/^(19[0-9]{2}|20[0-9]{2}|21[0-9]{2})$/', $v) === 1 && (int) $v <= (int) date('Y') + 10;
        if (! $yearValid($start)) {
            $add('Education', $row, 'Start year', 'must be a valid year.');
        }
        if ($current === 'Yes' && $end !== '') {
            $add('Education', $row, 'End year', 'must be blank while currently studying.');
        } elseif ($current !== 'Yes' && ! $yearValid($end)) {
            $add('Education', $row, 'End year', 'must be a valid year unless currently studying.');
        } elseif ($yearValid($start) && $yearValid($end) && (int) $end < (int) $start) {
            $add('Education', $row, 'End year', 'cannot be before the start year.');
        }
    }
    foreach ($cv['Certifications & training'] ?? [] as $i => $r) {
        if (implode('', $r) === '') {
            continue;
        }
        $row = $i + 1;
        if (($r['Certification name'] ?? '') === '') {
            $add('Certifications & training', $row, 'Certification name', 'is required.');
        }
        if (($r['Issuing organisation'] ?? '') === '') {
            $add('Certifications & training', $row, 'Issuing organisation', 'is required.');
        }
        $obtained = $dateValue($r['Date obtained'] ?? '');
        if ($obtained === null) {
            $add('Certifications & training', $row, 'Date obtained', 'must be a valid date.');
        } elseif ($obtained > new DateTimeImmutable('today')) {
            $add('Certifications & training', $row, 'Date obtained', 'cannot be in the future.');
        }
    }
    foreach ($cv['Professional memberships'] ?? [] as $i => $r) {
        if (implode('', $r) === '') {
            continue;
        }
        $row = $i + 1;
        $dates = [];
        foreach (['Date acquired', 'Date renewed', 'Next renewal/expiry date'] as $field) {
            $value = $r[$field] ?? '';
            if ($field === 'Date acquired' && $value === '') {
                $add('Professional memberships', $row, $field, 'is required.');
            }
            if ($value !== '' && ($parsed = $dateValue($value)) === null) {
                $add('Professional memberships', $row, $field, 'must be a valid date.');
            } elseif ($value !== '') {
                $dates[$field] = $parsed;
                if ($field !== 'Next renewal/expiry date' && $parsed > new DateTimeImmutable('today')) {
                    $add('Professional memberships', $row, $field, 'cannot be in the future.');
                }
            }
        }
        foreach (['Professional body', 'Membership type', 'Membership/Registration number'] as $field) {
            if (($r[$field] ?? '') === '') {
                $add('Professional memberships', $row, $field, 'is required.');
            }
        }
        if (isset($dates['Date acquired'],$dates['Date renewed']) && $dates['Date renewed'] < $dates['Date acquired']) {
            $add('Professional memberships', $row, 'Date renewed', 'cannot be before the acquired date.');
        }
        $previous = $dates['Date renewed'] ?? $dates['Date acquired'] ?? null;
        if ($previous && isset($dates['Next renewal/expiry date']) && $dates['Next renewal/expiry date'] < $previous) {
            $add('Professional memberships', $row, 'Next renewal/expiry date', 'cannot be before the previous registration date.');
        }
    }
    foreach ($cv['Languages'] ?? [] as $i => $r) {
        if (implode('', $r) !== '' && ($r['Language'] ?? '') === '') {
            $add('Languages', $i + 1, 'Language', 'is required.');
        }
    }
    foreach ($cv['Referees'] ?? [] as $i => $r) {
        $contact = $r['Phone or email'] ?? '';
        if ($contact !== '' && filter_var($contact, FILTER_VALIDATE_EMAIL) === false &&
           (! preg_match($phonePattern, $contact) || preg_match_all('/[0-9]/', $contact) > 15 || preg_match_all('/[0-9]/', $contact) < 7)) {
            $add('Referees', $i + 1, 'Phone or email', 'must be a valid email address or phone number.');
        }
    }

    return $errors;
}
