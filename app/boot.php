<?php
declare(strict_types=1);
ini_set('display_errors','0');
$https = !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS']!=='off';
header("Content-Security-Policy: default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin');
header('Cache-Control: no-store');
if($https) header('Strict-Transport-Security: max-age=31536000');
ini_set('session.use_strict_mode','1');
session_name('neocv');
session_set_cookie_params(['path'=>'/','httponly'=>true,'samesite'=>'Strict','secure'=>$https]);
session_start();
if(isset($_SESSION['uid']) && time()-$_SESSION['seen']>3600) $_SESSION=[];
$_SESSION['seen']=time();
$_SESSION['csrf']??=bin2hex(random_bytes(32));

// section => [repeatable, fields]
const SPEC=[
 'Personal details'=>[false,['Full name','Job title','Email','Phone','Location']],
 'Profile'=>[false,['Summary']],
 'Experience'=>[true,['Role','Employer','Period','Achievements']],
 'Education'=>[true,['Institution','Qualification','Period']],
 'Certifications and memberships'=>[true,['Name','Issuer','Year']],
 'Skills'=>[false,['Skills','Languages']],
 'Referees'=>[true,['Name','Position','Organisation','Phone or email']],
];
function q(string $sql,array $a=[]):PDOStatement{
 static $db;
 if(!$db){$c=require __DIR__.'/config.php';
  $db=new PDO($c['dsn'],$c['user'],$c['pass'],[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);}
 $s=$db->prepare($sql);$s->execute($a);return $s;
}
function e(string $s):string{return htmlspecialchars($s,ENT_QUOTES|ENT_SUBSTITUTE,'UTF-8');}
function in(string $k):string{return is_string($_POST[$k]??null)?$_POST[$k]:'';}
function go(string $p):never{header("Location: ?p=$p");exit;}
function clean(mixed $in):array{
 $out=[];
 foreach(SPEC as $s=>[$many,$fields]){
  $rows=is_array($in[$s]??null)?array_slice(array_values($in[$s]),0,$many?15:1):[];
  foreach($rows as $r) foreach($fields as $i=>$f){
   $v=is_array($r)&&is_string($r[$f]??null)?$r[$f]:'';
   $out[$s][count($out[$s]??[])-($i?1:0)][$f]=mb_substr($v,0,2000);
  }
 }
 return $out;
}
