<?php
/* ==========================================================================
   Furniworld — ADMIN: open / download a resume (careers) or portfolio file (vendors).
   GET  api/admin-file.php?t=career|vendor&id=<record id>[&download=1]
   Only a signed-in admin may use it (401 otherwise). The file is never reachable by its address: storage/ is blocked from the web,
   and the file name is read from the database, never from the request.
   ========================================================================== */
declare(strict_types=1);
require __DIR__ . '/auth.php';

if (!in_array($_SERVER['REQUEST_METHOD'] ?? 'GET', ['GET', 'HEAD'], true)) { http_response_code(405); header('Allow: GET, HEAD'); exit; }
send_security_headers();
if (!admin_current()) { http_response_code(401); header('Content-Type: text/plain; charset=utf-8'); echo 'Please sign in to the admin panel again.'; exit; }
session_write_close();

function fw_file_fail(int $code, string $msg): void {
  http_response_code($code); header('Content-Type: text/plain; charset=utf-8'); header('Cache-Control: no-store'); echo $msg; exit;
}

$what = (string)($_GET['t'] ?? '');
$id   = ctype_digit((string)($_GET['id'] ?? '')) ? (int)$_GET['id'] : 0;
$map  = ['career' => ['career_applications', 'resume_path'], 'vendor' => ['vendor_applications', 'portfolio'], 'payment' => ['orders', 'pay_proof']];
if (!isset($map[$what]) || $id < 1) fw_file_fail(400, 'Invalid request.');

try { $stored = (string)db_val('SELECT ' . $map[$what][1] . ' FROM ' . $map[$what][0] . ' WHERE id = ?', [$id]); }
catch (Throwable $e) { error_log('[furniworld admin-file] ' . $e->getMessage()); fw_file_fail(500, 'Could not read the record.'); }

/* only files this site stored itself: applications/ or payments/ <date>-<16 hex>-<safe name> */
if (!preg_match('#^(applications|payments)/\d{8}-[a-f0-9]{16}-([A-Za-z0-9._-]+)$#', $stored, $m) || ($what === 'payment') !== ($m[1] === 'payments')) fw_file_fail(404, 'This record has no uploaded file.');
$dir  = realpath(__DIR__ . '/../storage/' . $m[1]);
$file = $dir !== false ? realpath($dir . '/' . basename($stored)) : false;
if ($file === false || strpos($file, $dir . DIRECTORY_SEPARATOR) !== 0 || !is_file($file)) fw_file_fail(404, 'The file is missing from the server.');

$name = $m[2];
$ext  = strtolower(pathinfo($name, PATHINFO_EXTENSION));
$types = ['pdf' => 'application/pdf', 'jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'png' => 'image/png',
          'doc' => 'application/msword', 'docx' => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'zip' => 'application/zip'];
$inline = in_array($ext, ['pdf', 'jpg', 'jpeg', 'png'], true) && empty($_GET['download']);

header('Content-Type: ' . ($types[$ext] ?? 'application/octet-stream'));
header('Content-Disposition: ' . ($inline ? 'inline' : 'attachment') . '; filename="' . $name . '"');
header('Content-Length: ' . (string)filesize($file));
header('X-Content-Type-Options: nosniff');
header('Cache-Control: private, no-store');
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'HEAD') exit;
while (ob_get_level() > 0) { @ob_end_clean(); }
readfile($file);