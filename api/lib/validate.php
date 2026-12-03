<?php
/* ==========================================================================
   Furniworld — input validation for everything the admin panel saves.
   Every value is checked on the SERVER (the browser's checks are only for convenience).
   A problem throws FwInvalid(message, field) -> the endpoint answers 422 and the admin sees the message.
   Convention: the fw_*_in() readers return null when the key is ABSENT (partial update: leave it alone).
   ========================================================================== */
declare(strict_types=1);
require_once __DIR__ . '/../db.php';

if (PHP_SAPI !== 'cli' && realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(403); exit; }

const FW_ROOT = __DIR__ . '/../..';                    // website root (the folder that holds index.html)

class FwInvalid extends Exception {
  public $field;
  public function __construct(string $message, string $field = '') { parent::__construct($message); $this->field = $field; }
}
class FwNotFound extends Exception {}
class FwUnsupported extends Exception {}

function fw_has(array $d, string $k): bool { return array_key_exists($k, $d); }
function fw_strlen(string $s): int { return function_exists('mb_strlen') ? mb_strlen($s, 'UTF-8') : strlen($s); }
/** trim that also removes Unicode spaces (like JavaScript's String.trim) */
function fw_trim(string $s): string { return (string)preg_replace('/^[\s\p{Z}]+|[\s\p{Z}]+$/u', '', $s); }

/* ------------------------------------------------------------------ text */
/** Text field. $required: must be present-and-non-empty on create (and non-empty whenever it IS sent). */
function fw_text(array $d, string $k, string $label, int $max, bool $required = false, bool $multiline = false): ?string {
  if (!fw_has($d, $k)) {
    if ($required) throw new FwInvalid("$label is required", $k);
    return null;
  }
  $v = $d[$k];
  if ($v === null) $v = '';
  if (is_int($v) || is_float($v)) $v = (string)$v;
  if (!is_string($v)) throw new FwInvalid("$label is not valid", $k);
  $v = (string)preg_replace($multiline ? '/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/' : '/[\x00-\x1F\x7F]+/', $multiline ? '' : ' ', $v);
  $v = fw_trim($v);
  if ($v === '' && $required) throw new FwInvalid("$label is required", $k);
  if (fw_strlen($v) > $max) throw new FwInvalid("$label is too long (maximum $max characters)", $k);
  return $v;
}
/**
 * A MANDATORY text field: on create it must be sent; on update it may be left out (unchanged),
 * but if it IS sent it can never be blank.
 */
function fw_text_must(array $d, string $k, string $label, int $max, bool $isNew, bool $multiline = false): ?string {
  if (!fw_has($d, $k)) { if ($isNew) throw new FwInvalid("$label is required", $k); return null; }
  return fw_text($d, $k, $label, $max, true, $multiline);
}
function fw_email_in(array $d, string $k, string $label, bool $required = false): ?string {
  $v = fw_text($d, $k, $label, 190, $required);
  if ($v !== null && $v !== '' && !filter_var($v, FILTER_VALIDATE_EMAIL)) throw new FwInvalid("$label is not a valid e-mail address", $k);
  return $v;
}

/* --------------------------------------------------------------- numbers */
function fw_number($v, string $label, string $field = '') {
  if (is_string($v)) $v = trim(str_replace(',', '', $v));
  if ($v === '' || $v === null || is_bool($v) || !is_numeric($v)) throw new FwInvalid("$label must be a number", $field);
  $f = (float)$v;
  if (!is_finite($f)) throw new FwInvalid("$label must be a number", $field);
  return $f;
}
function fw_int_in(array $d, string $k, string $label, int $min, int $max): ?int {
  if (!fw_has($d, $k)) return null;
  $f = fw_number($d[$k], $label, $k);
  if ($f != floor($f)) throw new FwInvalid("$label must be a whole number", $k);
  if ($f < $min || $f > $max) throw new FwInvalid("$label must be between $min and $max", $k);
  return (int)$f;
}
/** money / measurement -> '1234.50' (2 decimals). */
function fw_dec_in(array $d, string $k, string $label, float $min = 0.0, float $max = 99999999.99): ?string {
  if (!fw_has($d, $k)) return null;
  $f = fw_number($d[$k], $label, $k);
  if ($f < $min || $f > $max) throw new FwInvalid("$label must be between " . fw_plain($min) . " and " . fw_plain($max), $k);
  return number_format($f, 2, '.', '');
}
/** like fw_dec_in but blank / 0 means "not set" -> NULL (dimensions, discount) */
function fw_dec_or_null_in(array $d, string $k, string $label, float $min = 0.0, float $max = 99999999.99): ?array {
  if (!fw_has($d, $k)) return null;                                  // absent -> leave alone
  $v = $d[$k];
  if ($v === '' || $v === null || (is_numeric($v) && (float)$v == 0.0)) return ['v' => null];   // present but empty -> NULL
  return ['v' => fw_dec_in($d, $k, $label, $min, $max)];
}
function fw_plain(float $f): string { return rtrim(rtrim(number_format($f, 2, '.', ''), '0'), '.'); }
function fw_bool_in(array $d, string $k): ?int {
  if (!fw_has($d, $k)) return null;
  $v = $d[$k];
  return ($v === true || $v === 1 || $v === '1' || $v === 'true' || $v === 'on') ? 1 : 0;
}
function fw_enum_in(array $d, string $k, string $label, array $allowed, bool $required = false): ?string {
  if (!fw_has($d, $k)) { if ($required) throw new FwInvalid("$label is required", $k); return null; }
  $v = is_string($d[$k]) ? trim($d[$k]) : '';
  foreach ($allowed as $a) if (strcasecmp($a, $v) === 0) return $a;        // returns the canonical spelling
  throw new FwInvalid("$label must be one of: " . implode(', ', $allowed), $k);
}

/* ------------------------------------------------------------------ slugs */
function fw_slugify(string $s): string {
  $s = strtolower(fw_trim($s));
  $s = trim((string)preg_replace('/[^a-z0-9]+/', '-', $s), '-');
  return $s !== '' ? $s : 'item';
}
/** Unique slug in $table (fixed table name from our own code, never from the browser). Appends -2, -3 ... on a clash. */
function fw_unique_slug(string $table, string $slug, int $max, ?int $exceptId): string {
  $base = substr($slug, 0, $max - 6);
  $try  = $base;
  for ($i = 2; $i < 1000; $i++) {
    $hit = db_val('SELECT id FROM ' . db_ident($table) . ' WHERE slug = ? AND id <> ? LIMIT 1', [$try, $exceptId ?? 0]);
    if ($hit === null) return $try;
    $try = $base . '-' . $i;
  }
  throw new FwInvalid('Could not create a unique URL name; please change the name', 'slug');
}

/* ----------------------------------------------------------------- images */
/**
 * An image reference is accepted only if it is
 *   - a file of this website:       assets/....        (must exist on disk, no "..")
 *   - an Unsplash photo link:       https://images.unsplash.com/....
 * Uploaded pictures (data: strings) are rejected here: uploads are stored as real files by the upload endpoint.
 */
function fw_image_ok(string $v): bool {
  if (strlen($v) > 255) return false;
  if (preg_match('#^https://images\.unsplash\.com/[\w\-/.?=&%]+$#', $v)) return true;
  if (preg_match('#^assets/[\w\-/.]+$#', $v) && strpos($v, '..') === false && strpos($v, '//') === false) {
    return is_file(FW_ROOT . '/' . $v);
  }
  return false;
}
/** only the SHAPE of an image reference (used for the image being replaced: the old file may no longer exist) */
function fw_image_shape_ok(string $v): bool {
  if (strlen($v) > 255) return false;
  if (preg_match('#^https://images\.unsplash\.com/[\w\-/.?=&%]+$#', $v)) return true;
  return (bool)preg_match('#^assets/[\w\-/.]+$#', $v) && strpos($v, '..') === false && strpos($v, '//') === false;
}
/** @return string|null  null = key absent; '' = cleared */
function fw_image_in(array $d, string $k, string $label, bool $required = false): ?string {
  if (!fw_has($d, $k)) { if ($required) throw new FwInvalid("$label is required", $k); return null; }
  $v = $d[$k];
  if ($v === null || $v === '') { if ($required) throw new FwInvalid("$label is required", $k); return ''; }
  if (!is_string($v)) throw new FwInvalid("$label is not valid", $k);
  return fw_check_image($v, $label, $k);
}
function fw_check_image(string $v, string $label, string $field): string {
  $v = trim($v);
  if (stripos($v, 'data:') === 0) throw new FwInvalid("$label: please upload the picture with the Upload button (or choose one from the library)", $field);
  if (!fw_image_ok($v)) throw new FwInvalid("$label: that image was not found. Choose one from the library or paste an Unsplash link", $field);
  return $v;
}
/** list of images (max $max) */
function fw_images_in(array $d, string $k, string $label, int $max): ?array {
  if (!fw_has($d, $k)) return null;
  $v = $d[$k];
  if ($v === null || $v === '') return [];
  if (!is_array($v)) throw new FwInvalid("$label is not valid", $k);
  $out = [];
  foreach ($v as $s) {
    if (!is_string($s) || trim($s) === '') continue;
    $out[] = fw_check_image($s, $label, $k);
  }
  $out = array_values(array_unique($out));
  if (count($out) > $max) throw new FwInvalid("$label: at most $max pictures are allowed", $k);
  return $out;
}

/* ------------------------------------------------------------------ lists */
function fw_strlist_in(array $d, string $k, string $label, int $maxItems, int $maxLen, bool $unique = true): ?array {
  if (!fw_has($d, $k)) return null;
  $v = $d[$k];
  if ($v === null || $v === '') return [];
  if (!is_array($v)) throw new FwInvalid("$label is not valid", $k);
  $out = []; $seen = [];
  foreach ($v as $s) {
    if (is_int($s) || is_float($s)) $s = (string)$s;
    if (!is_string($s)) throw new FwInvalid("$label is not valid", $k);
    $s = fw_trim((string)preg_replace('/[\x00-\x1F\x7F]+/', ' ', $s));
    if ($s === '') continue;
    if (fw_strlen($s) > $maxLen) throw new FwInvalid("$label: each entry can be at most $maxLen characters", $k);
    $key = function_exists('mb_strtolower') ? mb_strtolower($s, 'UTF-8') : strtolower($s);
    if ($unique && isset($seen[$key])) continue;
    $seen[$key] = true;
    $out[] = $s;
  }
  if (count($out) > $maxItems) throw new FwInvalid("$label: at most $maxItems entries are allowed", $k);
  return $out;
}
/** colour swatches -> ['#aabbcc', ...] */
function fw_colors_in(array $d, string $k): ?array {
  $list = fw_strlist_in($d, $k, 'Colours', 12, 9);
  if ($list === null) return null;
  $out = [];
  foreach ($list as $c) {
    if (!preg_match('/^#([0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/', $c)) throw new FwInvalid("\"$c\" is not a valid colour (use a code like #b18a63)", $k);
    $out[] = strtolower($c);
  }
  return array_values(array_unique($out));
}

/** true only when the request comes from this same computer (XAMPP): used to show the REAL error while developing, never on the live site */
function fw_is_local(): bool { $ip = (string)($_SERVER['REMOTE_ADDR'] ?? ''); return $ip === '127.0.0.1' || $ip === '::1'; }
/** the exception as one readable line (only ever sent to a local browser) */
function fw_debug_line(Throwable $e): string { return get_class($e) . ': ' . $e->getMessage() . ' (' . basename($e->getFile()) . ':' . $e->getLine() . ')'; }

/**
 * The site configuration: api/config.php (safe to commit) overlaid with api/config.local.php if it exists.
 * Put the SMTP password ONLY in config.local.php: that file is git-ignored and blocked from the web.
 */
function fw_load_config(): array {
  $c = require __DIR__ . '/../config.php';
  $local = __DIR__ . '/../config.local.php';
  if (is_file($local)) { $l = require $local; if (is_array($l)) $c = array_replace_recursive($c, $l); }
  return $c;
}
