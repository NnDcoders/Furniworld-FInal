<?php
/* ==========================================================================
   Furniworld — ADMIN SAVE endpoint. Every create / edit / delete in the admin panel goes through here.
   POST (JSON):  { "op": "create|update|delete|save", "coll": "products", "id": "12", "data": { ... } }
   Needs: a signed-in admin (401) and the CSRF token in the X-CSRF-Token header (403).
   Answer: { ok:true, id, item, refresh:{collection:[...]}, warnings:[] }  or  { ok:false, error, field } (400/401/403/404/409/422/501).
   ========================================================================== */
declare(strict_types=1);
require __DIR__ . '/auth.php';
require __DIR__ . '/lib/writers.php';

const FW_MAX_BODY = 4194304;       // 4 MB

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') { http_response_code(405); header('Allow: POST'); exit; }
$admin = admin_api_guard();
if (stripos($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') === false) json_out(['ok' => false, 'error' => 'Unsupported request.'], 415);

$raw = file_get_contents('php://input', false, null, 0, FW_MAX_BODY + 1);
if ($raw === false || strlen($raw) > FW_MAX_BODY) json_out(['ok' => false, 'error' => 'That request is too large.'], 413);
$in = json_decode($raw, true);
if (!is_array($in)) json_out(['ok' => false, 'error' => 'Invalid request.'], 400);

$op   = is_string($in['op'] ?? null) ? $in['op'] : '';
$coll = is_string($in['coll'] ?? null) ? $in['coll'] : '';
$id   = null;
if (isset($in['id']) && $in['id'] !== '' && $in['id'] !== null) {
  if (!is_scalar($in['id']) || !preg_match('/^[0-9]{1,10}$/', (string)$in['id'])) json_out(['ok' => false, 'error' => 'Invalid record id.'], 400);
  $id = (int)$in['id'];
}
$data = $in['data'] ?? [];
if ($coll === 'content') { $obj = json_decode($raw); $data = is_object($obj) ? ($obj->data ?? null) : null; }   // keep {} as an object for the content editor

try {
  $res = fw_write($op, $coll, $id, $data, $admin);
  $details = is_array($data) ? ['fields' => array_slice(array_keys($data), 0, 30)] : null;
  if ($coll === 'products' || $coll === 'categories') $details['name'] = is_array($data) ? ($data['name'] ?? null) : null;
  audit($admin['id'], $op, $coll, $res['id'] !== null ? (int)$res['id'] : ($id ?? null), $details);
  json_out(['ok' => true] + $res);
} catch (FwInvalid $e) {
  json_out(['ok' => false, 'error' => $e->getMessage(), 'field' => $e->field], 422);
} catch (FwNotFound $e) {
  json_out(['ok' => false, 'error' => $e->getMessage()], 404);
} catch (FwUnsupported $e) {
  json_out(['ok' => false, 'error' => $e->getMessage()], 501);
} catch (PDOException $e) {
  if (db_is_duplicate($e)) json_out(['ok' => false, 'error' => 'That value is already used by another record.'], 409);
  if (db_is_fk_error($e))  json_out(['ok' => false, 'error' => 'This record is linked to other data. Remove those links first.'], 409);
  throw $e;                                                   // anything else: logged, generic message to the browser
}
