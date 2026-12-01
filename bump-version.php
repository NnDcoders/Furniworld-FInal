<?php
/* ==========================================================================
   Furniworld — cache buster. Run after you update any .js or .css file:
       C:\xampp\php\php.exe bump-version.php 16
   Every page loads its scripts as  js/store.js?v=15 . The browser keeps a script for up to a WEEK, so after you replace a file
   the old copy may keep running until the number in that address changes. This changes it on every page in one go.
   ========================================================================== */
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
$v = $argv[1] ?? '';
if (!ctype_digit($v)) { fwrite(STDERR, "Usage: php bump-version.php 16\n"); exit(1); }
$files = array_merge(glob(__DIR__ . '/*.html') ?: [], glob(__DIR__ . '/admin/*.php') ?: []);
$refs = 0; $touched = 0;
foreach ($files as $f) {
  $s = file_get_contents($f);
  $c = preg_replace('/(\.(?:js|css))\?v=\d+/', '${1}?v=' . $v, $s, -1, $n);
  if ($n > 0 && $c !== $s) { file_put_contents($f, $c); $refs += $n; $touched++; }
}
echo "Done: $refs script/style references in $touched files now use v=$v\nPress Ctrl+F5 once in the browser.\n";
