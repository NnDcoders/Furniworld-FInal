<?php
/* ==========================================================================
   Furniworld — READ layer: turns the normalized tables into the exact objects the website's
   JavaScript expects (js/store.js -> DB.getData('products') etc.).

   Rules every mapper follows
   - every "id" is sent as a STRING  (the JS compares ids with === against URL / data-attribute strings)
   - relations are sent the way the JS stores them: category.parent = parent NAME, product.category = category NAME
   - empty objects stay objects ({}), never [] (PHP's json_encode would turn an empty array into [])
   - PUBLIC scope: only published/active/approved rows and NO personal data
     ADMIN scope : everything (only ever served by admin-bootstrap.php, behind the admin login)
   ========================================================================== */
declare(strict_types=1);
require_once __DIR__ . '/../db.php';

if (PHP_SAPI !== 'cli' && realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(403); exit; }

/* ------------------------------------------------------------------ helpers */
/** DECIMAL string / int -> int when whole, else float (JSON gets 1999 instead of "1999.00") */
function fw_num($v) {
  if ($v === null || $v === '') return 0;
  $f = (float)$v;
  return (floor($f) == $f && abs($f) < 1e15) ? (int)$f : $f;
}
function fw_s($v): string { return $v === null ? '' : (string)$v; }
/** number -> text the way JavaScript prints it (12 -> "12", 12.5 -> "12.5") */
function fw_num_text($n): string { return rtrim(rtrim(number_format((float)$n, 4, '.', ''), '0'), '.'); }
/** UNIX timestamp -> ISO-8601 UTC string, the form the JS expects in `createdAt` (new Date(x.createdAt)) */
function fw_iso($ts): string { return $ts === null || $ts === '' ? '' : gmdate('Y-m-d\TH:i:s\Z', (int)$ts); }
/** group rows by a key: [ key => [row, row, ...] ] */
function fw_group(array $rows, string $key): array { $o = []; foreach ($rows as $r) $o[(int)$r[$key]][] = $r; return $o; }

/* ---------------------------------------------------------------- categories */
function fw_categories(): array {
  $rows  = db_all('SELECT id, name, slug, parent_id, group_name, sort_order, icon, description, image, fallback_image FROM categories ORDER BY sort_order, id');
  $names = [];
  foreach ($rows as $r) $names[(int)$r['id']] = $r['name'];
  $subs = [];
  foreach (db_all('SELECT category_id, name FROM subcategories ORDER BY id') as $s) $subs[(int)$s['category_id']][] = $s['name'];

  $out = [];
  foreach ($rows as $r) {
    $id = (int)$r['id'];
    $out[] = [
      'id'            => (string)$id,
      'name'          => $r['name'],
      'slug'          => $r['slug'],
      'parent'        => $r['parent_id'] !== null ? ($names[(int)$r['parent_id']] ?? '') : '',
      'group'         => fw_s($r['group_name']),
      'order'         => (int)$r['sort_order'],
      'icon'          => fw_s($r['icon']) !== '' ? $r['icon'] : 'bi-grid',
      'description'   => fw_s($r['description']),
      'subcategories' => $subs[$id] ?? [],
      'image'         => fw_s($r['image']),
      'fallback'      => fw_s($r['fallback_image']),
    ];
  }
  return $out;
}

/* ------------------------------------------------------------------ products */
/**
 * product_options storage convention (one row per option group):
 *   option_name   'Number of chairs'
 *   choices       JSON list of labels            ["4 chairs (as shown)","5 chairs","6 chairs"]
 *   price_addons  JSON list, same order          [{"add":0,"pct":0},{"add":5500,"pct":0},{"add":0,"pct":10}]
 *   the special row  option_name = 'Custom size'  carries  price_addons {"add":0,"pct":12}  (turns on L x W x H boxes)
 * This rebuilds the text format that the storefront's Opts.parse() reads (see js/options.js).
 */
function fw_options_text(array $rows): string {
  $lines = [];
  foreach ($rows as $r) {
    $name = trim((string)$r['option_name']);
    if ($name === '') continue;
    $add = json_decode((string)($r['price_addons'] ?? ''), true);
    if (preg_match('/^custom\s*size$/i', $name)) {
      $lines[] = 'Custom size: +' . fw_num_text(is_array($add) ? ($add['pct'] ?? 0) : 0) . '%';
      continue;
    }
    $choices = json_decode((string)($r['choices'] ?? ''), true);
    if (!is_array($choices) || !$choices) continue;
    $parts = [];
    foreach (array_values($choices) as $i => $label) {
      $a   = (is_array($add) && isset($add[$i]) && is_array($add[$i])) ? $add[$i] : [];
      $pct = (float)($a['pct'] ?? 0);
      $amt = (float)($a['add'] ?? 0);
      $s   = trim((string)$label);
      if ($pct != 0)      $s .= ($pct > 0 ? ' +' : ' ') . fw_num_text($pct) . '%';
      elseif ($amt != 0)  $s .= ($amt > 0 ? ' +' : ' ') . fw_num_text($amt);
      $parts[] = $s;
    }
    $lines[] = $name . ': ' . implode(' | ', $parts);
  }
  return implode("\n", $lines);
}

function fw_products(bool $all): array {
  $where = $all ? '' : "WHERE p.status = 'Active'";          // visitors only ever see Active products
  $rows = db_all("SELECT p.id, p.product_code, p.slug, p.name, p.material, p.price, p.discount_price, p.quantity, p.status,
                         p.short_desc, p.long_desc, p.height, p.width, p.length, p.weight, p.color,
                         p.featured, p.best_seller, p.new_arrival,
                         c.name AS category_name, c.image AS category_image, s.name AS subcategory_name,
                         UNIX_TIMESTAMP(p.created_at) AS ts
                  FROM products p
                  JOIN categories c ON c.id = p.category_id
                  LEFT JOIN subcategories s ON s.id = p.subcategory_id
                  $where ORDER BY p.id");
  if (!$rows) return [];

  $scope = $all ? '' : "WHERE product_id IN (SELECT id FROM products WHERE status = 'Active')";
  $images  = fw_group(db_all("SELECT product_id, path FROM product_images $scope ORDER BY product_id, sort_order, id"), 'product_id');
  $colors  = fw_group(db_all("SELECT product_id, hex FROM product_colors $scope ORDER BY product_id, id"), 'product_id');
  $options = fw_group(db_all("SELECT product_id, option_name, choices, price_addons FROM product_options $scope ORDER BY product_id, id"), 'product_id');

  $out = [];
  foreach ($rows as $r) {
    $id  = (int)$r['id'];
    $img = array_column($images[$id] ?? [], 'path');
    if (!$img && fw_s($r['category_image']) !== '') $img = [$r['category_image']];   // never a broken <img>: fall back to the category picture
    $out[] = [
      'id'               => (string)$id,
      'productId'        => $r['product_code'],
      'slug'             => $r['slug'],
      'name'             => $r['name'],
      'category'         => $r['category_name'],
      'subcategory'      => fw_s($r['subcategory_name']),
      'material'         => fw_s($r['material']),
      'price'            => fw_num($r['price']),
      'discountPrice'    => fw_num($r['discount_price']),
      'quantity'         => (int)$r['quantity'],
      'status'           => $r['status'],
      'images'           => $img,
      'shortDescription' => fw_s($r['short_desc']),
      'longDescription'  => fw_s($r['long_desc']),
      'height'           => fw_num($r['height']),      // the page prints "L × W × H cm", so these are numbers, never null
      'width'            => fw_num($r['width']),
      'length'           => fw_num($r['length']),
      'weight'           => fw_num($r['weight']),
      'color'            => fw_s($r['color']),
      'colors'           => array_column($colors[$id] ?? [], 'hex'),
      'optionsText'      => fw_options_text($options[$id] ?? []),
      'featured'         => (int)$r['featured'] === 1,
      'bestSeller'       => (int)$r['best_seller'] === 1,
      'newArrival'       => (int)$r['new_arrival'] === 1,
      'createdAt'        => fw_iso($r['ts']),             // the shop's "Newest" sort and the admin read this
    ];
  }
  return $out;
}

/* ------------------------------------------------------------------ services */
function fw_services(bool $all): array {
  $where = $all ? '' : "WHERE status = 'Published'";
  $rows  = db_all("SELECT id, name, tagline, slug, sort_order, icon, description, image, cta, status FROM services $where ORDER BY sort_order, id");
  if (!$rows) return [];
  $ben = fw_group(db_all('SELECT service_id, benefit FROM service_benefits ORDER BY service_id, id'), 'service_id');
  $out = [];
  foreach ($rows as $r) {
    $id = (int)$r['id'];
    $out[] = ['id' => (string)$id, 'name' => $r['name'], 'tagline' => fw_s($r['tagline']), 'slug' => $r['slug'],
      'order' => (int)$r['sort_order'], 'icon' => fw_s($r['icon']) !== '' ? $r['icon'] : 'bi-grid',
      'description' => fw_s($r['description']), 'benefits' => array_column($ben[$id] ?? [], 'benefit'),
      'image' => fw_s($r['image']), 'cta' => fw_s($r['cta']), 'status' => $r['status']];
  }
  return $out;
}

/* ------------------------------------------------------------------ projects */
function fw_projects(bool $all): array {
  $where = $all ? '' : "WHERE status = 'Published'";
  $rows  = db_all("SELECT id, name, category, location, DATE_FORMAT(completion_date, '%Y-%m') AS month, description, cover_image, status
                   FROM projects $where ORDER BY id");
  if (!$rows) return [];
  $imgs = fw_group(db_all('SELECT project_id, path FROM project_images ORDER BY project_id, sort_order, id'), 'project_id');
  $used = fw_group(db_all('SELECT pp.project_id, p.name FROM project_products pp JOIN products p ON p.id = pp.product_id ORDER BY pp.project_id, p.name'), 'project_id');
  $out = [];
  foreach ($rows as $r) {
    $id = (int)$r['id'];
    $out[] = ['id' => (string)$id, 'name' => $r['name'], 'category' => fw_s($r['category']), 'location' => fw_s($r['location']),
      'completionDate' => fw_s($r['month']), 'description' => fw_s($r['description']), 'coverImage' => fw_s($r['cover_image']),
      'images' => array_column($imgs[$id] ?? [], 'path'), 'productsUsed' => array_column($used[$id] ?? [], 'name'), 'status' => $r['status']];
  }
  return $out;
}

/* ------------------------------------------------------------ gallery / team */
function fw_gallery(): array {
  $out = [];
  foreach (db_all('SELECT id, title, category, caption, image, featured FROM gallery_items ORDER BY id') as $r) {
    $out[] = ['id' => (string)$r['id'], 'title' => $r['title'], 'category' => fw_s($r['category']), 'caption' => fw_s($r['caption']),
      'image' => $r['image'], 'featured' => (int)$r['featured'] === 1];
  }
  return $out;
}
function fw_team(): array {
  $out = [];
  foreach (db_all('SELECT id, name, role, bio, photo FROM team_members ORDER BY sort_order, id') as $r) {
    $out[] = ['id' => (string)$r['id'], 'name' => $r['name'], 'role' => fw_s($r['role']), 'bio' => fw_s($r['bio']),
      'image' => fw_s($r['photo']) !== '' ? $r['photo'] : 'assets/images/team/t1.svg'];
  }
  return $out;
}

/* ------------------------------------------------------------------ feedback */
function fw_feedback(bool $all): array {
  $where = $all ? '' : "WHERE status = 'Approved'";
  $out = [];
  foreach (db_all("SELECT id, name, contact_number, email, rating, product_or_service, content, status, featured, UNIX_TIMESTAMP(created_at) AS ts
                   FROM feedback $where ORDER BY id") as $r) {
    $row = ['id' => (string)$r['id'], 'name' => $r['name'], 'rating' => (int)$r['rating'],
      'productOrService' => fw_s($r['product_or_service']), 'content' => $r['content'], 'status' => $r['status'],
      'featured' => (int)$r['featured'] === 1, 'createdAt' => fw_iso($r['ts'])];
    if ($all) { $row['contactNumber'] = fw_s($r['contact_number']); $row['email'] = fw_s($r['email']); }   // personal data: admin only
    $out[] = $row;
  }
  return $out;
}

/* ------------------------------------------------------- content + settings */
/** site_content rows (content_key, JSON in content_val) -> one object, exactly what content.js reads from DB.getData('content',{}) */
function fw_content(): object {
  $o = [];
  foreach (db_all('SELECT content_key, content_val FROM site_content ORDER BY content_key') as $r) {
    $v = json_decode((string)$r['content_val']);                    // no assoc flag: {} stays an object
    $o[$r['content_key']] = json_last_error() === JSON_ERROR_NONE ? $v : $r['content_val'];
  }
  return (object)$o;
}
function fw_settings(bool $all): object {
  $numeric = ['shippingFlat', 'freeShippingAbove', 'taxPercent'];
  $public  = ['storeName', 'logo', 'currency', 'address', 'phone', 'email', 'shippingFlat', 'freeShippingAbove', 'taxPercent',
              'upiId', 'upiName', 'payQr', 'payNote'];                // payment keys are used by checkout later
  $o = [];
  foreach (db_all('SELECT setting_key, setting_val FROM site_settings ORDER BY setting_key') as $r) {
    $k = $r['setting_key'];
    if (!$all && !in_array($k, $public, true)) continue;            // e.g. adminName / adminEmail never reach visitors
    $o[$k] = in_array($k, $numeric, true) ? fw_num($r['setting_val']) : fw_s($r['setting_val']);
  }
  return (object)$o;
}

/* ------------------------------------------------------------------- bundle */
function fw_catalog_payload(bool $admin): array {
  return [
    'categories' => fw_categories(),
    'products'   => fw_products($admin),
    'services'   => fw_services($admin),
    'projects'   => fw_projects($admin),
    'gallery'    => fw_gallery(),
    'team'       => fw_team(),
    'feedback'   => fw_feedback($admin),
    'content'    => fw_content(),
    'settings'   => fw_settings($admin),
  ];
}

function fw_send_json(array $payload, bool $private): void {
  $json = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
  if ($json === false) db_fail('JSON encoding failed: ' . json_last_error_msg());
  header('Content-Type: application/json; charset=utf-8');
  header('X-Content-Type-Options: nosniff');
  header('Cache-Control: ' . ($private ? 'private, no-store' : 'no-cache'));   // always revalidate: stock and prices must be fresh
  echo $json;
  exit;
}
