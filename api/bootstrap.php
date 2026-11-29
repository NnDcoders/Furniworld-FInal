<?php
/* PUBLIC data for the storefront pages: one request per page load. Only published/active/approved rows, no personal data. */
declare(strict_types=1);
require __DIR__ . '/lib/catalog.php';

if (!in_array($_SERVER['REQUEST_METHOD'] ?? 'GET', ['GET', 'HEAD'], true)) {
  http_response_code(405);
  header('Allow: GET, HEAD');
  exit;
}
fw_send_json(['ok' => true, 'scope' => 'public', 'data' => fw_catalog_payload(false)], false);
