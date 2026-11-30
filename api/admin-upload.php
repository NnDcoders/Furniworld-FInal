<?php
/* ==========================================================================
   Furniworld — ADMIN IMAGE UPLOAD.
   POST multipart/form-data, field "file". Needs a signed-in admin (401) and the CSRF token in X-CSRF-Token (403).
   Answer: { ok:true, path:"assets/uploads/xxxx.jpg" }  or  { ok:false, error } (400/401/403/413/415/500).
   The returned path is what the rest of the admin saves (api/lib/validate.php accepts it because the file exists).
   ========================================================================== */
declare(strict_types=1);
require __DIR__ . '/auth.php';

const FW_UPLOAD_MAX = 2097152;     // 2 MB, same as js/store.js Media.MAX
const FW_UPLOAD_DIR = 'assets/uploads';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') { http_response_code(405); header('Allow: POST'); exit; }
$admin = admin_api_guard();

$f = $_FILES['file'] ?? null;
if (!$f || !is_array($f) || is_array($f['error'] ?? null)) json_out(['ok' => false, 'error' => 'No file received.'], 400);
$err = (int)$f['error'];
if ($err === UPLOAD_ERR_INI_SIZE || $err === UPLOAD_ERR_FORM_SIZE) json_out(['ok' => false, 'error' => 'Images must be 2 MB or smaller.'], 413);
if ($err !== UPLOAD_ERR_OK || !is_uploaded_file((string)$f['tmp_name'])) json_out(['ok' => false, 'error' => 'The upload failed. Please try again.'], 400);
$size = (int)$f['size'];
if ($size <= 0) json_out(['ok' => false, 'error' => 'That file is empty.'], 400);
if ($size > FW_UPLOAD_MAX) json_out(['ok' => false, 'error' => 'Images must be 2 MB or smaller.'], 413);

/* the real type comes from the file's content, never from its name or the browser's claim */
$tmp  = (string)$f['tmp_name'];
$mime = function_exists('finfo_open') ? (string)finfo_file(finfo_open(FILEINFO_MIME_TYPE), $tmp) : '';
$ext  = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp', 'image/svg+xml' => 'svg'];

$head = (string)file_get_contents($tmp, false, null, 0, 4096);
if ($mime === 'text/plain' || $mime === 'text/xml' || $mime === 'application/xml' || $mime === '') {
  if (stripos($head, '<svg') !== false) $mime = 'image/svg+xml';
}
if (!isset($ext[$mime])) json_out(['ok' => false, 'error' => 'Not a supported image. Use JPG, PNG, WebP or SVG.'], 415);

if ($mime === 'image/svg+xml') {
  $svg = (string)file_get_contents($tmp);
  /* an SVG can carry scripts: refuse anything active or external */
  if (preg_match('#<\s*(script|foreignObject|iframe|object|embed|audio|video)#i', $svg)
      || preg_match('#\son[a-z]+\s*=#i', $svg)
      || preg_match('#(javascript:|data:text/html|<!ENTITY|<!DOCTYPE[^>]*\[|xlink:href\s*=\s*["\']?https?:|href\s*=\s*["\']?https?:)#i', $svg)
      || stripos($svg, '<?php') !== false) {
    json_out(['ok' => false, 'error' => 'That SVG contains scripts or external links and cannot be used.'], 415);
  }
} else {
  $info = @getimagesize($tmp);
  if (!$info || ($info['mime'] ?? '') !== $mime) json_out(['ok' => false, 'error' => 'That file is not a valid image.'], 415);
}

$dirAbs = dirname(__DIR__) . '/' . FW_UPLOAD_DIR;
if (!is_dir($dirAbs) && !@mkdir($dirAbs, 0755, true)) { error_log('[Furniworld] cannot create ' . $dirAbs); json_out(['ok' => false, 'error' => 'The server could not store the image.'], 500); }

$name = date('Ymd') . '-' . bin2hex(random_bytes(8)) . '.' . $ext[$mime];     // our own name: the original name is never used
$dest = $dirAbs . '/' . $name;
if (!move_uploaded_file($tmp, $dest)) { error_log('[Furniworld] move_uploaded_file failed to ' . $dest); json_out(['ok' => false, 'error' => 'The server could not store the image.'], 500); }
@chmod($dest, 0644);

audit($admin['id'], 'upload', 'media', null, ['file' => $name, 'bytes' => $size]);
json_out(['ok' => true, 'path' => FW_UPLOAD_DIR . '/' . $name]);
