<?php
/* ADMIN data for the admin pages: needs a signed-in admin (401 otherwise). Includes inactive/unpublished rows and personal data. */
declare(strict_types=1);
require __DIR__ . '/auth.php';
require __DIR__ . '/lib/catalog.php';
require __DIR__ . '/lib/orders.php';
require __DIR__ . '/lib/forms.php';

$admin = admin_api_guard();
$data  = fw_catalog_payload(true);

/* collections that arrive in later steps: present but empty so the admin screens do not break meanwhile */
foreach (['media'] as $k) $data[$k] = [];
try {
  $data['orders']    = fw_orders();       // Step 5: real orders placed at checkout (read-only here; status changes arrive in Step 7)
  $data['customers'] = fw_customers();
} catch (Throwable $e) {                // the Step 5 tables are not created yet (database/step5-orders.sql): keep the admin usable
  error_log('[furniworld admin] orders/customers not available: ' . $e->getMessage());
  $data['orders'] = []; $data['customers'] = [];
}
try {
  $data['inquiries']  = fw_inquiries();   // Step 6: what visitors sent through the forms (read-only here; status changes arrive in Step 7)
  $data['careers']    = fw_careers();
  $data['vendors']    = fw_vendors();
  $data['newsletter'] = fw_newsletter();
} catch (Throwable $e) {
  error_log('[furniworld admin] form submissions not available: ' . $e->getMessage());
  foreach (['inquiries', 'careers', 'vendors', 'newsletter'] as $k) $data[$k] = [];
}

if (empty($data['settings']->adminName)) $data['settings']->adminName = $admin['name'];   // header shows who is signed in
fw_send_json(['ok' => true, 'scope' => 'admin', 'me' => $admin, 'data' => $data], true);
