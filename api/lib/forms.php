<?php
/* ==========================================================================
   Furniworld — STEP 6: the public forms (contact, vendor, careers, feedback, newsletter).
   Every submission is validated on the server, SAVED in the database first (so it is never lost), and then e-mailed to
   the right mailbox. The browser's mail app is never opened any more.

     fw_form_submit($kind, $_POST)   validate -> rate limit -> store file -> save row -> returns what to e-mail afterwards
     fw_form_send_mail($job)         e-mail the right mailbox (call AFTER the answer has gone back to the visitor)
     fw_inquiries() fw_careers() fw_vendors() fw_newsletter()    read-only lists for the admin panel

   Which mailbox gets which form (config.php 'routes' can override; these are the defaults):
     inquiry (General inquiry tab + Services page) -> sales@     vendor -> purchase@     careers -> hr@
     feedback -> cc@                                              newsletter -> info@        (info@ is always copied)
   ========================================================================== */
declare(strict_types=1);
require_once __DIR__ . '/validate.php';
require_once __DIR__ . '/catalog.php';          // fw_iso() for the admin lists below

if (PHP_SAPI !== 'cli' && realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(403); exit; }

const FW_FORM_DEFAULT_ROUTE = ['inquiry' => 'sales', 'vendor' => 'purchase', 'careers' => 'hr', 'feedback' => 'cc', 'newsletter' => 'info'];
const FW_FORM_EXT_KIND      = ['pdf' => 'pdf', 'doc' => 'ole', 'docx' => 'zip', 'zip' => 'zip', 'jpg' => 'jpg', 'jpeg' => 'jpg', 'png' => 'png'];

/** A problem the visitor can understand (too many submissions, file too big ...) */
class FwFormProblem extends Exception {
  public $http; public $codeName;
  public function __construct(string $message, int $http = 400, string $codeName = 'invalid') { parent::__construct($message); $this->http = $http; $this->codeName = $codeName; }
}

/** config.php, but a broken or missing file must never stop a message from being SAVED (only the e-mail really needs it) */
function fw_form_config(): array {
  try { $c = fw_load_config(); if (is_array($c)) return $c; }
  catch (Throwable $e) { error_log('[furniworld form] config.php could not be loaded: ' . $e->getMessage()); }
  return ['max_file_mb' => 5, 'rate_limit' => 8];
}

/* ------------------------------------------------------------------ small validators */
function fw_form_cut(string $s, int $n): string { return function_exists('mb_substr') ? mb_substr($s, 0, $n, 'UTF-8') : substr($s, 0, $n); }

/** same rule as the browser (js/ui.js F.check): an Indian mobile number; stored as 10 digits */
function fw_form_phone(array $d, string $k, string $label, bool $required = true): ?string {
  $v = fw_text($d, $k, $label, 25, $required);
  if ($v === null || $v === '') return null;
  $c = (string)preg_replace('/[\s-]+/', '', $v);
  if (!preg_match('/^(?:\+?91)?([6-9][0-9]{9})$/', $c, $m)) throw new FwInvalid('Enter a valid 10-digit Indian mobile number', $k);
  return $m[1];
}
function fw_form_url(array $d, string $k, string $label): ?string {
  $v = fw_text($d, $k, $label, 255);
  if ($v === null || $v === '') return null;
  if (!preg_match('#^https?://[^\s/]+\.[^\s/]+#i', $v)) throw new FwInvalid("$label must be a full web address starting with http:// or https://", $k);
  return $v;
}
function fw_form_message(array $d, string $k, string $label, int $max, bool $required, int $min = 0): ?string {
  $v = fw_text($d, $k, $label, $max, $required, true);
  if ($v !== null && $v !== '' && $min > 0 && fw_strlen($v) < $min) throw new FwInvalid("Please write at least $min characters in \"$label\"", $k);
  return $v;
}

/* ------------------------------------------------------------------ uploaded files (resume / portfolio) */
/**
 * Checks one uploaded file by what it REALLY is (its first bytes), not by what the browser says.
 * Returns null when no file was sent (and it was optional), else ['tmp','ext','safe','data'].
 */
function fw_form_file(string $field, bool $required, string $label, int $maxMb): ?array {
  $f = $_FILES[$field] ?? null;
  if (!is_array($f) || ($f['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_NO_FILE) {
    if ($required) throw new FwInvalid("Please attach your $label", $field);
    return null;
  }
  $err = (int)$f['error'];
  if ($err === UPLOAD_ERR_INI_SIZE || $err === UPLOAD_ERR_FORM_SIZE) throw new FwInvalid("The $label is larger than the server allows ($maxMb MB maximum)", $field);
  if ($err !== UPLOAD_ERR_OK) throw new FwInvalid("The $label could not be uploaded. Please try again", $field);
  $size = (int)$f['size'];
  if ($size <= 0 || $size > $maxMb * 1048576) throw new FwInvalid("The $label must be smaller than $maxMb MB", $field);
  $tmp = (string)$f['tmp_name'];
  if (!is_uploaded_file($tmp)) throw new FwInvalid("The $label could not be uploaded. Please try again", $field);

  $orig = basename((string)$f['name']);
  $ext  = strtolower(pathinfo($orig, PATHINFO_EXTENSION));
  if (!isset(FW_FORM_EXT_KIND[$ext])) throw new FwInvalid("The $label must be a PDF, Word, ZIP, JPG or PNG file", $field);

  $data = (string)file_get_contents($tmp);
  $head = substr($data, 0, 8);
  $kind = null;
  if (strncmp($head, '%PDF', 4) === 0) $kind = 'pdf';
  elseif (strncmp($head, "PK\x03\x04", 4) === 0) $kind = 'zip';                  // .zip and .docx
  elseif (strncmp($head, "\xD0\xCF\x11\xE0", 4) === 0) $kind = 'ole';            // .doc
  elseif (strncmp($head, "\xFF\xD8\xFF", 3) === 0) $kind = 'jpg';
  elseif (strncmp($head, "\x89PNG", 4) === 0) $kind = 'png';
  if ($kind !== FW_FORM_EXT_KIND[$ext]) throw new FwInvalid("The $label does not look like a real ." . $ext . ' file', $field);

  $base = (string)preg_replace('/[^A-Za-z0-9_-]+/', '_', pathinfo($orig, PATHINFO_FILENAME));
  $base = trim(fw_form_cut($base, 50), '_') ?: 'file';
  return ['tmp' => $tmp, 'ext' => $ext, 'safe' => $base . '.' . $ext, 'data' => $data];
}

/** moves the checked file into storage/applications/ (private: .htaccess denies every web request there) and returns its relative path */
function fw_form_store_file(array $f): string {
  $root = realpath(FW_ROOT) ?: FW_ROOT;
  $dir  = $root . '/storage/applications';
  if (!is_dir($dir) && !@mkdir($dir, 0750, true) && !is_dir($dir)) throw new RuntimeException('Cannot create ' . $dir);
  $ht = $root . '/storage/.htaccess';
  if (!is_file($ht)) @file_put_contents($ht, "# private files: never served to the web\n<IfModule mod_authz_core.c>\n  Require all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\n  Order allow,deny\n  Deny from all\n</IfModule>\n");
  $name = date('Ymd') . '-' . bin2hex(random_bytes(8)) . '-' . $f['safe'];     // random part = cannot be guessed; the rest = readable in the admin
  if (!@move_uploaded_file($f['tmp'], $dir . '/' . $name)) throw new RuntimeException('Cannot save the uploaded file');
  @chmod($dir . '/' . $name, 0640);
  return 'applications/' . $name;
}

/* ------------------------------------------------------------------ the five forms */
/** @return array ['table','cols'=>[column=>value],'file'=>?array,'fileCol'=>?string,'subject','rows'=>[[label,value]],'replyTo','replyName','atts'=>[]] */
function fw_form_prepare(string $kind, array $d, int $maxMb): array {
  switch ($kind) {
    case 'inquiry':
      $name = (string)fw_text($d, 'name', 'Full name', 150, true);
      $email = (string)fw_email_in($d, 'email', 'Email', true);
      $phone = (string)fw_form_phone($d, 'contactNumber', 'Contact number');
      $cat = fw_form_cut((string)(fw_text($d, 'category', 'Category', 200) ?? ''), 100);
      $subj = (string)(fw_text($d, 'subject', 'Subject', 200) ?? '');
      $msg = (string)fw_form_message($d, 'context', 'Message', 5000, true, 10);
      return [
        'table' => 'inquiries', 'file' => null, 'fileCol' => null,
        'cols' => ['name' => $name, 'email' => $email, 'contact_number' => $phone, 'category' => $cat !== '' ? $cat : 'General Inquiry', 'context' => $subj !== '' ? $subj . ': ' . $msg : $msg],
        'subject' => ($cat !== '' ? $cat : 'General inquiry') . ($subj !== '' ? ' — ' . $subj : '') . ' — ' . $name,
        'rows' => [['Category', $cat], ['Subject', $subj], ['Name', $name], ['Phone', $phone], ['Email', $email], ['Message', $msg]],
        'replyTo' => $email, 'replyName' => $name,
      ];

    case 'vendor':
      $biz = (string)fw_text($d, 'businessName', 'Business name', 200, true);
      $person = (string)fw_text($d, 'contactPerson', 'Contact person', 150, true);
      $email = (string)fw_email_in($d, 'email', 'Email', true);
      $phone = (string)fw_form_phone($d, 'phone', 'Phone number');
      $cat = (string)fw_text($d, 'category', 'Business category', 100, true);
      $gst = strtoupper((string)(fw_text($d, 'gstNumber', 'GST number', 20) ?? ''));
      if ($gst !== '' && !preg_match('/^[0-9A-Z]{15}$/', $gst)) throw new FwInvalid('GST number must be 15 characters', 'gstNumber');
      $addr = (string)fw_form_message($d, 'address', 'Company address', 500, true);
      $site = (string)(fw_form_url($d, 'website', 'Website') ?? '');
      $prod = (string)fw_form_message($d, 'productsServices', 'Products / services offered', 3000, true);
      $msg = (string)(fw_form_message($d, 'message', 'Message', 3000, false) ?? '');
      $file = fw_form_file('portfolio', false, 'portfolio file', $maxMb);
      return [
        'table' => 'vendor_applications', 'file' => $file, 'fileCol' => 'portfolio',
        'cols' => ['business_name' => $biz, 'contact_person' => $person, 'email' => $email, 'phone' => $phone, 'category' => $cat, 'address' => $addr,
                   'gst_number' => $gst !== '' ? $gst : null, 'website' => $site !== '' ? $site : null, 'products_services' => $prod, 'message' => $msg !== '' ? $msg : null],
        'subject' => 'Vendor registration — ' . $biz . ' (' . $cat . ')',
        'rows' => [['Business', $biz], ['Contact person', $person], ['Phone', $phone], ['Email', $email], ['Category', $cat], ['GST number', $gst],
                   ['Address', $addr], ['Website', $site], ['Products / services', $prod], ['Message', $msg]],
        'replyTo' => $email, 'replyName' => $person,
      ];

    case 'careers':
      $name = (string)fw_text($d, 'name', 'Full name', 150, true);
      $email = (string)fw_email_in($d, 'email', 'Email', true);
      $phone = (string)fw_form_phone($d, 'contactNumber', 'Phone number');
      $pos = (string)fw_text($d, 'position', 'Position applied for', 150, true);
      $exp = (string)fw_text($d, 'experience', 'Experience', 100, true);
      $site = (string)(fw_form_url($d, 'portfolio', 'Portfolio link') ?? '');
      $msg = (string)(fw_form_message($d, 'message', 'Message', 3000, false) ?? '');
      $file = fw_form_file('resume', true, 'resume', $maxMb);
      return [
        'table' => 'career_applications', 'file' => $file, 'fileCol' => 'resume_path',
        'cols' => ['name' => $name, 'email' => $email, 'contact_number' => $phone, 'position' => $pos, 'experience' => $exp,
                   'portfolio' => $site !== '' ? $site : null, 'context' => $msg !== '' ? $msg : null],
        'subject' => 'Job application — ' . $pos . ' — ' . $name,
        'rows' => [['Position', $pos], ['Name', $name], ['Phone', $phone], ['Email', $email], ['Experience', $exp], ['Portfolio', $site], ['Message', $msg]],
        'replyTo' => $email, 'replyName' => $name,
      ];

    case 'feedback':
      $name = (string)fw_text($d, 'name', 'Name', 150, true);
      $phone = (string)fw_form_phone($d, 'contactNumber', 'Contact number');
      $email = (string)fw_email_in($d, 'email', 'Email', true);
      $what = (string)fw_text($d, 'productOrService', 'Product / Service', 200, true);
      $rating = fw_int_in($d, 'rating', 'Rating', 1, 5);
      if ($rating === null) throw new FwInvalid('Please choose a rating', 'rating');
      $text = (string)fw_form_message($d, 'content', 'Your feedback', 5000, true);
      return [
        'table' => 'feedback', 'file' => null, 'fileCol' => null,
        // held for moderation: it only appears on the website after you approve it in the admin panel
        'cols' => ['name' => $name, 'contact_number' => $phone, 'email' => $email, 'rating' => $rating, 'product_or_service' => $what, 'content' => $text, 'status' => 'Pending', 'featured' => 0],
        'subject' => 'Feedback (' . $rating . '★) — ' . $what . ' — ' . $name,
        'rows' => [['Rating', $rating . ' / 5'], ['About', $what], ['Name', $name], ['Phone', $phone], ['Email', $email], ['Feedback', $text], ['Status', 'Pending your approval in the admin panel']],
        'replyTo' => $email, 'replyName' => $name,
      ];

    case 'newsletter':
      $email = (string)fw_email_in($d, 'email', 'Email', true);
      return [
        'table' => 'newsletter_subscribers', 'file' => null, 'fileCol' => null, 'cols' => ['email' => $email],
        'subject' => 'Newsletter sign-up', 'rows' => [['Email', $email], ['Source', 'Website footer / home page']],
        'replyTo' => $email, 'replyName' => '',
      ];
  }
  throw new FwFormProblem('Unknown form', 400, 'invalid');
}

/* ------------------------------------------------------------------ saving */
/**
 * @param array $d the posted fields.  @return array ['id'=>int,'already'=>bool,'job'=>array for fw_form_send_mail()]
 * @throws FwInvalid (422)  FwFormProblem (429 / 4xx)
 */
function fw_form_submit(string $kind, array $d, string $ip): array {
  $cfg = fw_form_config();
  $maxMb = max(1, (int)($cfg['max_file_mb'] ?? 5));

  /* too many submissions from one address (counted from the audit log; the limit is config.php 'rate_limit' per 10 minutes) */
  $limit = max(1, (int)($cfg['rate_limit'] ?? 8));
  $recent = 0;
  try { $recent = (int)db_val("SELECT COUNT(*) FROM audit_log WHERE action = 'form_submitted' AND ip = ? AND created_at > (NOW() - INTERVAL 10 MINUTE)", [$ip]); }
  catch (Throwable $e) { error_log('[furniworld form] rate-limit check skipped: ' . $e->getMessage()); }   // a problem here must not block a real visitor
  if ($recent >= $limit)
    throw new FwFormProblem('Too many messages from this connection. Please try again in a few minutes, or call us on +91 91046 24488', 429, 'rate');

  $p = fw_form_prepare($kind, $d, $maxMb);        // validates everything (and the uploaded file) before anything is written

  $stored = null; $atts = [];
  if ($p['file'] !== null) {
    $atts[] = ['name' => $p['file']['safe'], 'data' => $p['file']['data']];
    $stored = fw_form_store_file($p['file']);
    $p['cols'][$p['fileCol']] = $stored;
  }

  $already = false; $id = 0;
  try {
    $cols = array_keys($p['cols']);                // column names come from the code above, never from the visitor
    db_exec('INSERT INTO ' . $p['table'] . ' (' . implode(', ', $cols) . ') VALUES (' . db_placeholders(count($cols)) . ')', array_values($p['cols']));
    $id = db_insert_id();
  } catch (PDOException $e) {
    if ($kind === 'newsletter' && db_is_duplicate($e)) { $already = true; }          // already subscribed: that is fine
    else {
      if ($stored !== null) @unlink((realpath(FW_ROOT) ?: FW_ROOT) . '/storage/' . $stored);   // do not keep a file with no row
      throw $e;
    }
  }
  audit(null, 'form_submitted', $p['table'], $id > 0 ? $id : null, ['form' => $kind, 'already' => $already]);

  $p['rows'][] = ['Saved as', ($id > 0 ? '#' . $id : 'existing subscriber') . ' in the admin panel (' . $p['table'] . ')'];
  return ['id' => $id, 'already' => $already, 'job' => ['kind' => $kind, 'subject' => $p['subject'], 'rows' => $p['rows'], 'replyTo' => $p['replyTo'],
          'replyName' => $p['replyName'], 'atts' => $atts, 'already' => $already, 'ip' => $ip, 'id' => $id,
          'page' => fw_form_cut((string)preg_replace('/[^A-Za-z0-9._-]+/', '', (string)($d['page'] ?? '')), 60)]];
}

/* ------------------------------------------------------------------ e-mail */
/** Sends the submission to its mailbox (info@ copied). Never throws: the submission is already saved. Returns true when sent. */
function fw_form_send_mail(array $job): bool {
  try {
    require_once __DIR__ . '/mail.php';
    $cfg = fw_load_config();
    $info = (string)$cfg['boxes']['info'];
    $key  = $cfg['routes'][$job['kind']] ?? FW_FORM_DEFAULT_ROUTE[$job['kind']];
    $to   = (string)($cfg['boxes'][$key] ?? $info);
    if ($job['kind'] === 'newsletter' && !empty($job['already'])) return true;
    $cc   = $to !== $info ? [$info] : [];
    $subject = '[' . $cfg['site_name'] . '] ' . fwm_clean_line($job['subject'], 150);

    $h = function (string $s): string { return htmlspecialchars($s, ENT_QUOTES, 'UTF-8'); };
    $text = ''; $table = '';
    foreach ($job['rows'] as [$l, $v]) {
      $v = (string)$v;
      if ($v === '') continue;
      $text .= $l . ': ' . $v . "\n";
      $table .= '<tr><td style="padding:7px 12px 7px 0;color:#5b6785;vertical-align:top;white-space:nowrap;border-bottom:1px solid #eef1f8">' . $h($l)
              . '</td><td style="padding:7px 0;border-bottom:1px solid #eef1f8">' . nl2br($h($v)) . '</td></tr>';
    }
    $meta = 'Sent from the website' . ($job['page'] !== '' ? ' (' . $job['page'] . ')' : '') . ' · ' . date('d M Y, H:i') . ' · IP ' . $job['ip'];
    $text .= "\n-- \n" . $meta . "\n";
    $html = '<div style="font-family:Arial,Helvetica,sans-serif;color:#0b1b4d;max-width:640px;margin:auto;border:1px solid #e3e8f3;border-radius:10px;overflow:hidden">'
          . '<div style="background:#0b1b4d;color:#fff;padding:16px 22px;font-size:18px"><b style="color:#e6b54a">Furni</b>world &nbsp;<span style="font-size:12px;opacity:.7">The Craft of Luxurious Living</span></div>'
          . '<div style="padding:20px 22px"><h2 style="margin:0 0 14px;font-size:17px">' . $h($job['subject']) . '</h2>'
          . '<table cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;font-size:14px">' . $table . '</table>'
          . '<p style="margin:18px 0 0;font-size:12px;color:#8a94ad">' . $h($meta) . '</p></div></div>';

    $ok = fwm_send_logged($cfg, $job['kind'] . '_team', $job['id'] > 0 ? (int)$job['id'] : null, $to, $cc, $subject, $text, $html, $job['atts'], (string)$job['replyTo'], (string)$job['replyName']);
    if (!$ok) audit(null, 'form_mail_failed', (string)$job['kind'], $job['id'] > 0 ? (int)$job['id'] : null, ['subject' => $job['subject']]);
    fw_form_send_ack($cfg, $job, $to);          // the short "we received your message" reply to the visitor
    return $ok;
  } catch (Throwable $e) {
    error_log('[furniworld form mail] ' . ($job['kind'] ?? '?') . ': ' . $e->getMessage());
    audit(null, 'form_mail_failed', (string)($job['kind'] ?? 'form'), isset($job['id']) && $job['id'] > 0 ? (int)$job['id'] : null, ['subject' => $job['subject'] ?? '']);
    return false;
  }
}

/** at most 2 automatic replies per e-mail address per hour (so the form cannot be used to flood somebody else's inbox). Needs the mail_log table. */
function fw_ack_allowed(string $email): bool {
  try {
    return (int)db_val("SELECT COUNT(*) FROM mail_log WHERE recipient = ? AND status = 'sent' AND kind LIKE '%\\_ack' AND created_at > (NOW() - INTERVAL 1 HOUR)", [$email]) < 2;
  } catch (Throwable $e) { return false; }      // no mail_log table yet: no automatic replies
}

/** a short automatic reply to the person who used the form. It never repeats what they wrote, and replies go to the team mailbox. */
function fw_form_send_ack(array $cfg, array $job, string $teamBox): void {
  try {
    $email = (string)$job['replyTo'];
    if ($email === '' || !fwm_valid_email($email) || !empty($job['already'])) return;
    $T = [
      'inquiry'    => ['We received your message', 'Thank you for contacting Furniworld. Your message has reached our sales team, and we usually reply within one working day.'],
      'vendor'     => ['We received your vendor application', 'Thank you for your interest in working with Furniworld. Our purchase team has received your application and will contact you if it is a good fit.'],
      'careers'    => ['We received your application', 'Thank you for applying to Furniworld. Our HR team has received your application and will get in touch if your profile matches an opening.'],
      'feedback'   => ['Thank you for your feedback', 'Thank you for taking the time to share your feedback. Our customer-care team has received it, and it will appear on our website once it has been approved.'],
      'newsletter' => ['Welcome to the Furniworld newsletter', 'Thank you for subscribing. You will hear from us about new collections, offers and design ideas. If you did not sign up, you can simply ignore this email.'],
    ][$job['kind']] ?? null;
    if ($T === null || !fw_ack_allowed($email)) return;

    $name = trim((string)$job['replyName']);
    $hello = $name !== '' ? 'Dear ' . $name . ',' : 'Hello,';
    $h = function (string $s): string { return htmlspecialchars($s, ENT_QUOTES, 'UTF-8'); };
    $info = (string)$cfg['boxes']['info'];
    $text = $hello . "\n\n" . $T[1] . "\n\nFor anything urgent, call or WhatsApp us on +91 91046 24488 / +91 87807 07606.\n\nWarm regards,\nTeam Furniworld\n" . $info . "\n";
    $html = '<div style="font-family:Arial,Helvetica,sans-serif;color:#0b1b4d;max-width:600px;margin:auto;border:1px solid #e3e8f3;border-radius:10px;overflow:hidden">'
          . '<div style="background:#0b1b4d;color:#fff;padding:16px 22px;font-size:18px"><b style="color:#e6b54a">Furni</b>world &nbsp;<span style="font-size:12px;opacity:.7">The Craft of Luxurious Living</span></div>'
          . '<div style="padding:22px;font-size:14px;line-height:1.6"><p style="margin:0 0 12px">' . $h($hello) . '</p><p style="margin:0 0 12px">' . $h($T[1]) . '</p>'
          . '<p style="margin:0 0 12px">For anything urgent, call or WhatsApp us on <b>+91 91046 24488</b> / <b>+91 87807 07606</b>.</p>'
          . '<p style="margin:18px 0 0">Warm regards,<br>Team Furniworld<br><span style="color:#5b6785">' . $h($info) . '</span></p></div></div>';
    fwm_send_logged($cfg, $job['kind'] . '_ack', null, $email, [], '[' . $cfg['site_name'] . '] ' . $T[0], $text, $html, [], $teamBox, (string)$cfg['site_name']);
  } catch (Throwable $e) { error_log('[furniworld form ack] ' . $e->getMessage()); }
}

/* ------------------------------------------------------------------ admin: read-only lists */
function fw_inquiries(): array {
  $out = [];
  foreach (db_all('SELECT *, UNIX_TIMESTAMP(created_at) AS ts FROM inquiries ORDER BY id DESC') as $r) {
    $out[] = ['id' => (string)$r['id'], 'name' => (string)$r['name'], 'email' => (string)$r['email'], 'contactNumber' => (string)$r['contact_number'],
              'category' => (string)$r['category'], 'context' => (string)$r['context'], 'status' => $r['status'], 'createdAt' => fw_iso($r['ts'])];
  }
  return $out;
}
function fw_careers(): array {
  $out = [];
  foreach (db_all('SELECT *, UNIX_TIMESTAMP(created_at) AS ts FROM career_applications ORDER BY id DESC') as $r) {
    $out[] = ['id' => (string)$r['id'], 'name' => (string)$r['name'], 'email' => (string)$r['email'], 'contactNumber' => (string)$r['contact_number'],
              'position' => (string)$r['position'], 'experience' => (string)$r['experience'],
              'resume' => (string)preg_replace('/^applications\/\d{8}-[a-f0-9]{16}-/', '', (string)$r['resume_path']),   // the readable file name
              'portfolio' => (string)$r['portfolio'], 'context' => (string)$r['context'], 'status' => $r['status'], 'createdAt' => fw_iso($r['ts'])];
  }
  return $out;
}
function fw_vendors(): array {
  $out = [];
  foreach (db_all('SELECT *, UNIX_TIMESTAMP(created_at) AS ts FROM vendor_applications ORDER BY id DESC') as $r) {
    $out[] = ['id' => (string)$r['id'], 'businessName' => (string)$r['business_name'], 'contactPerson' => (string)$r['contact_person'], 'email' => (string)$r['email'],
              'phone' => (string)$r['phone'], 'category' => (string)$r['category'], 'address' => (string)$r['address'], 'gstNumber' => (string)$r['gst_number'],
              'website' => (string)$r['website'],
              'portfolio' => (string)preg_replace('/^applications\/\d{8}-[a-f0-9]{16}-/', '', (string)$r['portfolio']),
              'productsServices' => (string)$r['products_services'], 'message' => (string)$r['message'], 'status' => $r['status'], 'createdAt' => fw_iso($r['ts'])];
  }
  return $out;
}
function fw_newsletter(): array {
  $out = [];
  foreach (db_all('SELECT id, email, UNIX_TIMESTAMP(subscribed_at) AS ts FROM newsletter_subscribers ORDER BY id DESC') as $r) {
    $out[] = ['id' => (string)$r['id'], 'email' => (string)$r['email'], 'createdAt' => fw_iso($r['ts'])];
  }
  return $out;
}
