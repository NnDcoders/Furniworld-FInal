<?php
/* ==========================================================================
   Furniworld — WRITE layer: create / update / delete for everything the admin panel manages.
   One function per collection, all run inside a database transaction (all-or-nothing).

   Updates are PARTIAL: only the keys present in the request are changed (the admin's quick actions send e.g.
   {status:'Approved'} or {quantity:5}); child lists (images, colours, options, sub-categories, benefits ...)
   are replaced only when their key is present.
   Names the website uses (category name, product name) are resolved to ids here; the database keeps the relations by id,
   so renaming a category updates every product automatically.
   ========================================================================== */
declare(strict_types=1);
require_once __DIR__ . '/validate.php';
require_once __DIR__ . '/options.php';
require_once __DIR__ . '/catalog.php';
require_once __DIR__ . '/orders.php';
require_once __DIR__ . '/forms.php';

if (PHP_SAPI !== 'cli' && realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(403); exit; }

const FW_GROUPS          = ['Home Furniture', 'Commercial & Projects'];
const FW_PRODUCT_STATUS  = ['Active', 'Inactive', 'Draft', 'Out of Stock'];
const FW_PUBLISH_STATUS  = ['Published', 'Unpublished'];
const FW_FEEDBACK_STATUS = ['Pending', 'Approved', 'Rejected'];
/** which collections the browser must reload after a write (their displayed data depends on each other) */
const FW_REFRESH = [
  'categories' => ['categories', 'products'],
  'products'   => ['products', 'projects'],
  'services'   => ['services'], 'projects' => ['projects'], 'gallery' => ['gallery'], 'team' => ['team'],
  'feedback'   => ['feedback'], 'orders' => ['orders', 'products'], 'customers' => ['customers'], 'newsletter' => ['newsletter'], 'inquiries' => ['inquiries'], 'careers' => ['careers'], 'vendors' => ['vendors'], 'settings' => ['settings'], 'content' => ['content'],
];

/* ------------------------------------------------------------------ small tools */
function fw_warn(?string $add = null): array { static $w = []; if ($add !== null) $w[] = $add; return $w; }
function fw_lower(string $s): string { return function_exists('mb_strtolower') ? mb_strtolower($s, 'UTF-8') : strtolower($s); }
function fw_plural(int $n, string $one, string $many = ''): string { return $n . ' ' . ($n === 1 ? $one : ($many !== '' ? $many : $one . 's')); }
function fw_insert(string $table, array $cols): int {
  if (!$cols) throw new FwInvalid('Nothing to save');
  db_exec('INSERT INTO ' . db_ident($table) . ' (' . implode(',', array_map('db_ident', array_keys($cols))) . ') VALUES (' . db_placeholders(count($cols)) . ')', array_values($cols));
  return db_insert_id();
}
function fw_update(string $table, int $id, array $cols): void {
  if (!$cols) return;
  $set = implode(',', array_map(function ($c) { return db_ident($c) . ' = ?'; }, array_keys($cols)));
  db_exec('UPDATE ' . db_ident($table) . " SET $set WHERE id = ?", array_merge(array_values($cols), [$id]));
}
function fw_must_exist(string $table, int $id, string $what): array {
  $row = db_row('SELECT * FROM ' . db_ident($table) . ' WHERE id = ?', [$id]);
  if (!$row) throw new FwNotFound("$what was not found. It may already have been deleted. Reload the page");
  return $row;
}
function fw_null($v) { return ($v === '' || $v === null) ? null : $v; }

/* ======================================================================= INQUIRIES / CAREERS / VENDORS (status only) */
function fw_save_status_only(string $table, string $what, array $allowed, ?int $id, array $d): int {
  if ($id === null) throw new FwInvalid("$what are sent by visitors through the website forms and cannot be created here");
  fw_must_exist($table, $id, 'This record');
  $status = fw_enum_in($d, 'status', 'Status', $allowed, true);
  fw_update($table, $id, ['status' => $status]);
  return $id;
}
function fw_save_inquiry(?int $id, array $d): int { return fw_save_status_only('inquiries', 'Inquiries', ['New', 'In Progress', 'Responded', 'Closed'], $id, $d); }
function fw_save_career(?int $id, array $d): int  { return fw_save_status_only('career_applications', 'Applications', ['New', 'Reviewing', 'Shortlisted', 'Interview', 'Rejected', 'Hired'], $id, $d); }
function fw_save_vendor(?int $id, array $d): int  { return fw_save_status_only('vendor_applications', 'Applications', ['New', 'Reviewing', 'Approved', 'Rejected'], $id, $d); }

function fw_delete_simple(string $table, int $id): void { fw_must_exist($table, $id, 'This record'); db_exec('DELETE FROM ' . db_ident($table) . ' WHERE id = ?', [$id]); }
function fw_delete_inquiry(int $id): void { fw_delete_simple('inquiries', $id); }
function fw_delete_subscriber(int $id): void { fw_delete_simple('newsletter_subscribers', $id); }
/** removes an uploaded resume / portfolio file from storage/applications (only files this site stored itself) */
function fw_drop_application_file($path): void {
  $path = (string)$path;
  if (!preg_match('#^applications/\d{8}-[a-f0-9]{16}-[A-Za-z0-9._-]+$#', $path)) return;     // a web link or anything unexpected: leave alone
  $f = (realpath(FW_ROOT) ?: FW_ROOT) . '/storage/' . $path;
  if (is_file($f)) @unlink($f);
}
function fw_delete_career(int $id): void {
  $r = fw_must_exist('career_applications', $id, 'This application');
  db_exec('DELETE FROM career_applications WHERE id = ?', [$id]);
  fw_drop_application_file($r['resume_path'] ?? '');
}
function fw_delete_vendor(int $id): void {
  $r = fw_must_exist('vendor_applications', $id, 'This application');
  db_exec('DELETE FROM vendor_applications WHERE id = ?', [$id]);
  fw_drop_application_file($r['portfolio'] ?? '');
}

/* ======================================================================= CUSTOMERS (created at checkout; the admin can correct or remove them) */
function fw_save_customer(?int $id, array $d): int {
  if ($id === null) throw new FwInvalid('Customers are created automatically at checkout');
  fw_must_exist('customers', $id, 'This customer');
  $cols = [];
  $v = fw_text_must($d, 'name', 'Name', 150, false);        if ($v !== null) $cols['name'] = $v;
  $v = fw_text($d, 'phone', 'Phone', 25);                   if ($v !== null) $cols['phone'] = $v;
  $v = fw_email_in($d, 'email', 'E-mail');                  if ($v !== null) $cols['email'] = $v;
  foreach (['address1' => ['Address 1', 200], 'address2' => ['Address 2', 200], 'landmark' => ['Landmark', 150], 'area' => ['Area', 100],
            'pincode' => ['Pincode', 10], 'city' => ['City', 100], 'state' => ['State', 100]] as $k => [$label, $max]) {
    $v = fw_text($d, $k, $label, $max); if ($v !== null) $cols[$k] = $v;
  }
  if (!$cols) throw new FwInvalid('Nothing to change');
  fw_update('customers', $id, $cols);
  return $id;
}
function fw_delete_customer(int $id): void {
  fw_must_exist('customers', $id, 'This customer');
  if ((int)db_val('SELECT COUNT(*) FROM orders WHERE customer_id = ?', [$id]) > 0)
    throw new FwInvalid('This customer has orders and cannot be deleted. Their orders keep their own copy of the details');
  db_exec('DELETE FROM customers WHERE id = ?', [$id]);
}

/* ======================================================================= CATEGORIES */
function fw_save_category(?int $id, array $d): int {
  $isNew = $id === null;
  $old   = $isNew ? null : fw_must_exist('categories', $id, 'This category');
  $cols  = [];

  $name = fw_text_must($d, 'name', 'Name', 150, $isNew);
  if ($name !== null) {
    if (db_val('SELECT id FROM categories WHERE name = ? AND id <> ? LIMIT 1', [$name, $id ?? 0]) !== null) throw new FwInvalid("A category named \"$name\" already exists", 'name');
    $cols['name'] = $name;
  }
  if ($isNew || fw_has($d, 'slug')) {
    $s = fw_text($d, 'slug', 'URL name', 160) ?? '';
    $cols['slug'] = fw_unique_slug('categories', fw_slugify($s !== '' ? $s : ($name ?? $old['name'])), 160, $id);
  }

  /* parent: a sub-category belongs to ONE main category (max one level deep) */
  $parentId = $old ? ($old['parent_id'] !== null ? (int)$old['parent_id'] : null) : null;
  if (fw_has($d, 'parent')) {
    $pn = fw_text($d, 'parent', 'Parent category', 150) ?? '';
    if ($pn === '') { $parentId = null; }
    else {
      $pid = db_val('SELECT id FROM categories WHERE name = ? LIMIT 1', [$pn]);
      if ($pid === null) throw new FwInvalid("The main category \"$pn\" does not exist", 'parent');
      $pid = (int)$pid;
      if ($id !== null && $pid === $id) throw new FwInvalid('A category cannot be its own parent', 'parent');
      if (db_val('SELECT parent_id FROM categories WHERE id = ?', [$pid]) !== null) throw new FwInvalid('Choose a main category as the parent. Sub-categories cannot be nested more than one level', 'parent');
      if ($id !== null && (int)db_val('SELECT COUNT(*) FROM categories WHERE parent_id = ?', [$id]) > 0) throw new FwInvalid('This category already has sub-categories, so it cannot become a sub-category itself', 'parent');
      $parentId = $pid;
    }
    $cols['parent_id'] = $parentId;
  }
  $group = fw_enum_in($d, 'group', 'Group', FW_GROUPS);
  if ($parentId !== null) { $cols['group_name'] = (string)(db_val('SELECT group_name FROM categories WHERE id = ?', [$parentId]) ?: 'Commercial & Projects'); }   // a child always follows its parent's group
  elseif ($group !== null) { $cols['group_name'] = $group; }
  elseif ($isNew) { $cols['group_name'] = 'Commercial & Projects'; }

  $order = fw_int_in($d, 'order', 'Order', 0, 9999);
  if ($order !== null) $cols['sort_order'] = $order; elseif ($isNew) $cols['sort_order'] = 99;
  $icon = fw_text($d, 'icon', 'Icon', 255);
  if ($icon !== null) {
    if ($icon !== '' && !preg_match('/^[a-z0-9][a-z0-9 \-]*$/i', $icon)) throw new FwInvalid('Icon is not valid', 'icon');
    $cols['icon'] = $icon !== '' ? $icon : 'bi-grid';
  } elseif ($isNew) $cols['icon'] = 'bi-grid';
  $desc = fw_text($d, 'description', 'Description', 5000, false, true);
  if ($desc !== null) $cols['description'] = fw_null($desc);

  $fallback = fw_image_in($d, 'fallback', 'Fallback image');
  $image    = fw_image_in($d, 'image', 'Image');
  $dflt     = 'assets/images/categories/living-room.svg';
  if ($fallback !== null) $cols['fallback_image'] = $fallback !== '' ? $fallback : $dflt; elseif ($isNew) $cols['fallback_image'] = $dflt;
  if ($image !== null)    $cols['image']          = $image !== '' ? $image : ($cols['fallback_image'] ?? ($old['fallback_image'] ?? $dflt)); elseif ($isNew) $cols['image'] = $cols['fallback_image'] ?? $dflt;

  $subs = fw_strlist_in($d, 'subcategories', 'Sub-categories', 100, 150);

  if ($isNew) { $id = fw_insert('categories', $cols); } else { fw_update('categories', $id, $cols); }
  if ($subs !== null) fw_sync_subcategories($id, $subs);
  if (!$isNew && $parentId === null && isset($cols['group_name'])) db_exec('UPDATE categories SET group_name = ? WHERE parent_id = ?', [$cols['group_name'], $id]);   // children follow
  return $id;
}
/** keep existing rows (so products keep their sub-category), add new names, remove the ones that were taken out */
function fw_sync_subcategories(int $catId, array $names): void {
  $existing = db_all('SELECT id, name FROM subcategories WHERE category_id = ?', [$catId]);
  $byKey = [];
  foreach ($existing as $r) $byKey[fw_lower($r['name'])] = $r;
  $keep = [];
  foreach ($names as $n) {
    $k = fw_lower($n);
    if (isset($byKey[$k])) {
      $keep[(int)$byKey[$k]['id']] = true;
      if ($byKey[$k]['name'] !== $n) db_exec('UPDATE subcategories SET name = ? WHERE id = ?', [$n, (int)$byKey[$k]['id']]);
    } else {
      $keep[fw_insert('subcategories', ['category_id' => $catId, 'name' => $n])] = true;
    }
  }
  foreach ($existing as $r) if (!isset($keep[(int)$r['id']])) db_exec('DELETE FROM subcategories WHERE id = ?', [(int)$r['id']]);
}
function fw_delete_category(int $id): void {
  $row = fw_must_exist('categories', $id, 'This category');
  $p = (int)db_val('SELECT COUNT(*) FROM products WHERE category_id = ?', [$id]);
  if ($p > 0) throw new FwInvalid("\"{$row['name']}\" cannot be deleted: " . fw_plural($p, 'product') . ' still use it. Move or delete those products first');
  $c = (int)db_val('SELECT COUNT(*) FROM categories WHERE parent_id = ?', [$id]);
  if ($c > 0) throw new FwInvalid("\"{$row['name']}\" cannot be deleted: it still has " . fw_plural($c, 'sub-category', 'sub-categories') . '. Delete or move those first');
  db_exec('DELETE FROM categories WHERE id = ?', [$id]);          // its sub-category list goes with it (ON DELETE CASCADE)
}

/* ======================================================================== PRODUCTS */
function fw_next_product_code(): string {
  $max = (int)db_val("SELECT MAX(CAST(SUBSTRING(product_code, 4) AS UNSIGNED)) FROM products WHERE product_code LIKE 'FW-%'");
  $n = max(1000, $max);
  do { $code = 'FW-' . (++$n); } while (db_val('SELECT id FROM products WHERE product_code = ?', [$code]) !== null);
  return $code;
}
function fw_save_product(?int $id, array $d): int {
  $isNew = $id === null;
  $old   = $isNew ? null : fw_must_exist('products', $id, 'This product');
  $cols  = [];

  $name = fw_text_must($d, 'name', 'Name', 200, $isNew);
  if ($name !== null) $cols['name'] = $name;

  /* category / sub-category (the website sends NAMES; the database stores ids) */
  $catId = $old ? (int)$old['category_id'] : 0;
  if (fw_has($d, 'category')) {
    $cn  = fw_text($d, 'category', 'Category', 150, true);
    $cid = db_val('SELECT id FROM categories WHERE name = ? LIMIT 1', [$cn]);
    if ($cid === null) throw new FwInvalid("The category \"$cn\" does not exist", 'category');
    $catId = (int)$cid; $cols['category_id'] = $catId;
  } elseif ($isNew) { throw new FwInvalid('Category is required', 'category'); }

  if (fw_has($d, 'subcategory')) {
    $sn = fw_text($d, 'subcategory', 'Sub-category', 150) ?? '';
    if ($sn === '') { $cols['subcategory_id'] = null; }
    else {
      $sid = db_val('SELECT id FROM subcategories WHERE category_id = ? AND name = ? LIMIT 1', [$catId, $sn]);
      if ($sid === null) throw new FwInvalid("The sub-category \"$sn\" does not exist in this category", 'subcategory');
      $cols['subcategory_id'] = (int)$sid;
    }
  } elseif ($old && isset($cols['category_id']) && $old['subcategory_id'] !== null) {     // category changed: keep the sub-category only if it still fits
    $still = db_val('SELECT id FROM subcategories WHERE id = ? AND category_id = ?', [(int)$old['subcategory_id'], $catId]);
    if ($still === null) $cols['subcategory_id'] = null;
  }

  /* product code (auto-numbered when blank) */
  $code = fw_text($d, 'productId', 'Product ID', 30);
  if ($isNew && ($code === null || $code === '')) $code = fw_next_product_code();
  if ($code !== null && $code !== '') {
    if (db_val('SELECT id FROM products WHERE product_code = ? AND id <> ? LIMIT 1', [$code, $id ?? 0]) !== null) throw new FwInvalid("The product ID \"$code\" is already used by another product", 'productId');
    $cols['product_code'] = $code;
  }
  /* URL name */
  if ($isNew || fw_has($d, 'slug')) {
    $s = fw_text($d, 'slug', 'URL name', 200) ?? '';
    $cols['slug'] = fw_unique_slug('products', fw_slugify($s !== '' ? $s : ($name ?? $old['name'])), 200, $id);
  }

  $price = fw_dec_in($d, 'price', 'Price');
  if ($price !== null) $cols['price'] = $price; elseif ($isNew) throw new FwInvalid('Price is required', 'price');
  $effPrice = (float)($price ?? $old['price']);
  $disc = fw_dec_or_null_in($d, 'discountPrice', 'Discount price');
  $effDisc = $disc !== null ? $disc['v'] : ($old ? $old['discount_price'] : null);
  if ($effDisc !== null && (float)$effDisc >= $effPrice) $effDisc = null;                  // a discount must be lower than the price
  if ($disc !== null || $price !== null) $cols['discount_price'] = $effDisc;

  $qty = fw_int_in($d, 'quantity', 'Quantity', 0, 1000000);
  if ($qty !== null) $cols['quantity'] = $qty; elseif ($isNew) $cols['quantity'] = 0;
  $st = fw_enum_in($d, 'status', 'Status', FW_PRODUCT_STATUS);
  if ($st !== null) $cols['status'] = $st; elseif ($isNew) $cols['status'] = 'Active';

  foreach (['material' => ['material', 'Material', 150], 'color' => ['color', 'Colour name', 100]] as $k => [$col, $label, $max]) {
    $v = fw_text($d, $k, $label, $max); if ($v !== null) $cols[$col] = fw_null($v);
  }
  $v = fw_text($d, 'shortDescription', 'Short description', 500, false, true); if ($v !== null) $cols['short_desc'] = fw_null($v);
  $v = fw_text($d, 'longDescription', 'Long description', 20000, false, true); if ($v !== null) $cols['long_desc'] = fw_null($v);
  foreach (['height' => 'Height', 'width' => 'Width', 'length' => 'Length', 'weight' => 'Weight'] as $k => $label) {
    $v = fw_dec_or_null_in($d, $k, $label, 0.0, 100000.0); if ($v !== null) $cols[$k] = $v['v'];
  }
  foreach (['featured' => 'featured', 'bestSeller' => 'best_seller', 'newArrival' => 'new_arrival'] as $k => $col) {
    $v = fw_bool_in($d, $k); if ($v !== null) $cols[$col] = $v; elseif ($isNew) $cols[$col] = 0;
  }

  $images  = fw_images_in($d, 'images', 'Product pictures', 5);
  $colors  = fw_colors_in($d, 'colors');
  $options = fw_has($d, 'optionsText') ? fw_options_rows(is_string($d['optionsText']) ? $d['optionsText'] : '') : null;

  if ($isNew) { $id = fw_insert('products', $cols); }
  else { fw_update('products', $id, $cols); db_exec('UPDATE products SET updated_at = NOW() WHERE id = ?', [$id]); }

  if ($images !== null) {
    db_exec('DELETE FROM product_images WHERE product_id = ?', [$id]);
    foreach ($images as $i => $p) fw_insert('product_images', ['product_id' => $id, 'path' => $p, 'sort_order' => $i + 1]);
  }
  if ($colors !== null) {
    db_exec('DELETE FROM product_colors WHERE product_id = ?', [$id]);
    foreach ($colors as $h) fw_insert('product_colors', ['product_id' => $id, 'hex' => $h]);
  }
  if ($options !== null) {
    db_exec('DELETE FROM product_options WHERE product_id = ?', [$id]);
    foreach ($options as $r) fw_insert('product_options', ['product_id' => $id] + $r);
  }
  return $id;
}
function fw_delete_product(int $id): void {
  fw_must_exist('products', $id, 'This product');
  db_exec('DELETE FROM products WHERE id = ?', [$id]);   // pictures, colours, options, cart lines, project links go with it; past orders keep their own copy of the name/price
}

/* ======================================================================== SERVICES */
function fw_save_service(?int $id, array $d): int {
  $isNew = $id === null;
  $old   = $isNew ? null : fw_must_exist('services', $id, 'This service');
  $cols  = [];
  $name = fw_text_must($d, 'name', 'Name', 200, $isNew); if ($name !== null) $cols['name'] = $name;
  if ($isNew || fw_has($d, 'slug')) {
    $s = fw_text($d, 'slug', 'URL name', 220) ?? '';
    $cols['slug'] = fw_unique_slug('services', fw_slugify($s !== '' ? $s : ($name ?? $old['name'])), 220, $id);
  }
  $v = fw_text($d, 'tagline', 'Tagline', 255); if ($v !== null) $cols['tagline'] = fw_null($v);
  $o = fw_int_in($d, 'order', 'Order', 0, 9999); if ($o !== null) $cols['sort_order'] = $o; elseif ($isNew) $cols['sort_order'] = 99;
  $v = fw_text($d, 'icon', 'Icon', 255);
  if ($v !== null) { if ($v !== '' && !preg_match('/^[a-z0-9][a-z0-9 \-]*$/i', $v)) throw new FwInvalid('Icon is not valid', 'icon'); $cols['icon'] = $v !== '' ? $v : 'bi-stars'; } elseif ($isNew) $cols['icon'] = 'bi-stars';
  $v = fw_text($d, 'description', 'Description', 10000, false, true); if ($v !== null) $cols['description'] = fw_null($v);
  $img = fw_image_in($d, 'image', 'Image'); $dflt = 'assets/images/services/interior-design.svg';
  if ($img !== null) $cols['image'] = $img !== '' ? $img : $dflt; elseif ($isNew) $cols['image'] = $dflt;
  $v = fw_text($d, 'cta', 'Button text', 150); if ($v !== null) $cols['cta'] = $v !== '' ? $v : 'Request this service'; elseif ($isNew) $cols['cta'] = 'Request this service';
  $st = fw_enum_in($d, 'status', 'Status', FW_PUBLISH_STATUS); if ($st !== null) $cols['status'] = $st; elseif ($isNew) $cols['status'] = 'Published';
  $ben = fw_strlist_in($d, 'benefits', 'Benefits', 30, 500, false);

  if ($isNew) $id = fw_insert('services', $cols); else fw_update('services', $id, $cols);
  if ($ben !== null) {
    db_exec('DELETE FROM service_benefits WHERE service_id = ?', [$id]);
    foreach ($ben as $b) fw_insert('service_benefits', ['service_id' => $id, 'benefit' => $b]);
  }
  return $id;
}
function fw_delete_service(int $id): void { fw_must_exist('services', $id, 'This service'); db_exec('DELETE FROM services WHERE id = ?', [$id]); }

/* ======================================================================== PROJECTS */
function fw_month_in(array $d, string $k): ?array {
  if (!fw_has($d, $k)) return null;
  $v = is_string($d[$k]) ? trim($d[$k]) : '';
  if ($v === '') return ['v' => null];
  if (preg_match('/^(\d{4})-(\d{2})$/', $v, $m) && checkdate((int)$m[2], 1, (int)$m[1])) return ['v' => "$m[1]-$m[2]-01"];
  if (preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $v, $m) && checkdate((int)$m[2], (int)$m[3], (int)$m[1])) return ['v' => $v];
  throw new FwInvalid('Completion date is not valid (use year and month)', $k);
}
function fw_save_project(?int $id, array $d): int {
  $isNew = $id === null;
  $old   = $isNew ? null : fw_must_exist('projects', $id, 'This project');
  $cols  = [];
  $v = fw_text_must($d, 'name', 'Name', 200, $isNew); if ($v !== null) $cols['name'] = $v;
  $v = fw_text($d, 'category', 'Category', 100); if ($v !== null) $cols['category'] = fw_null($v);
  $v = fw_text($d, 'location', 'Location', 200); if ($v !== null) $cols['location'] = fw_null($v);
  $m = fw_month_in($d, 'completionDate'); if ($m !== null) $cols['completion_date'] = $m['v'];
  $v = fw_text($d, 'description', 'Description', 20000, false, true); if ($v !== null) $cols['description'] = fw_null($v);
  $st = fw_enum_in($d, 'status', 'Status', FW_PUBLISH_STATUS); if ($st !== null) $cols['status'] = $st; elseif ($isNew) $cols['status'] = 'Published';
  $images = fw_images_in($d, 'images', 'Project pictures', 20);
  $cover  = fw_image_in($d, 'coverImage', 'Cover image');
  /* a cleared cover falls back to the first gallery picture: the new list if it was sent, otherwise the stored one */
  $first = $images !== null ? ($images[0] ?? null) : ($old ? db_val('SELECT path FROM project_images WHERE project_id = ? ORDER BY sort_order, id LIMIT 1', [$id]) : null);
  $first = $first ?? 'assets/images/projects/lakeview-residence-1.svg';
  if ($cover !== null) $cols['cover_image'] = $cover === '' ? $first : $cover;
  elseif ($isNew) $cols['cover_image'] = $first;
  $used = fw_strlist_in($d, 'productsUsed', 'Products used', 100, 200);

  if ($isNew) $id = fw_insert('projects', $cols); else fw_update('projects', $id, $cols);
  if ($images !== null) {
    db_exec('DELETE FROM project_images WHERE project_id = ?', [$id]);
    foreach ($images as $i => $p) fw_insert('project_images', ['project_id' => $id, 'path' => $p, 'sort_order' => $i]);
  }
  if ($used !== null) {
    db_exec('DELETE FROM project_products WHERE project_id = ?', [$id]);
    foreach ($used as $n) {
      $pid = db_val('SELECT id FROM products WHERE name = ? LIMIT 1', [$n]);
      if ($pid === null) { fw_warn("The product \"$n\" was not found, so it was not linked to this project"); continue; }
      db_exec('INSERT IGNORE INTO project_products (project_id, product_id) VALUES (?, ?)', [$id, (int)$pid]);
    }
  }
  return $id;
}
function fw_delete_project(int $id): void { fw_must_exist('projects', $id, 'This project'); db_exec('DELETE FROM projects WHERE id = ?', [$id]); }

/* ================================================================ GALLERY / TEAM */
function fw_save_gallery(?int $id, array $d): int {
  $isNew = $id === null;
  if (!$isNew) fw_must_exist('gallery_items', $id, 'This photo');
  $cols = [];
  $v = fw_text_must($d, 'title', 'Title', 200, $isNew); if ($v !== null) $cols['title'] = $v;
  $v = fw_text($d, 'category', 'Category', 100); if ($v !== null) $cols['category'] = fw_null($v);
  $v = fw_text($d, 'caption', 'Caption', 500); if ($v !== null) $cols['caption'] = fw_null($v);
  $img = fw_image_in($d, 'image', 'Image'); $dflt = 'assets/images/gallery/g1.svg';
  if ($img !== null) $cols['image'] = $img === '' ? $dflt : $img; elseif ($isNew) $cols['image'] = $dflt;
  $v = fw_bool_in($d, 'featured'); if ($v !== null) $cols['featured'] = $v; elseif ($isNew) $cols['featured'] = 0;
  if ($isNew) return fw_insert('gallery_items', $cols);
  fw_update('gallery_items', $id, $cols); return $id;
}
function fw_delete_gallery(int $id): void { fw_must_exist('gallery_items', $id, 'This photo'); db_exec('DELETE FROM gallery_items WHERE id = ?', [$id]); }

function fw_save_team(?int $id, array $d): int {
  $isNew = $id === null;
  if (!$isNew) fw_must_exist('team_members', $id, 'This team member');
  $cols = [];
  $v = fw_text_must($d, 'name', 'Name', 150, $isNew); if ($v !== null) $cols['name'] = $v;
  $v = fw_text($d, 'role', 'Role', 150); if ($v !== null) $cols['role'] = fw_null($v);
  $v = fw_text($d, 'bio', 'Bio', 5000, false, true); if ($v !== null) $cols['bio'] = fw_null($v);
  $img = fw_image_in($d, 'image', 'Photo'); $dflt = 'assets/images/team/t1.svg';
  if ($img !== null) $cols['photo'] = $img === '' ? $dflt : $img; elseif ($isNew) $cols['photo'] = $dflt;
  if ($isNew) { $cols['sort_order'] = (int)db_val('SELECT COALESCE(MAX(sort_order), 0) + 1 FROM team_members'); return fw_insert('team_members', $cols); }
  fw_update('team_members', $id, $cols); return $id;
}
function fw_delete_team(int $id): void { fw_must_exist('team_members', $id, 'This team member'); db_exec('DELETE FROM team_members WHERE id = ?', [$id]); }

/* ======================================================================= FEEDBACK */
function fw_save_feedback(?int $id, array $d): int {
  $isNew = $id === null;
  if (!$isNew) fw_must_exist('feedback', $id, 'This review');
  $cols = [];
  $v = fw_text_must($d, 'name', 'Name', 150, $isNew); if ($v !== null) $cols['name'] = $v;
  $v = fw_text($d, 'contactNumber', 'Contact number', 20); if ($v !== null) $cols['contact_number'] = fw_null($v);
  $v = fw_email_in($d, 'email', 'E-mail'); if ($v !== null) $cols['email'] = fw_null($v);
  $v = fw_int_in($d, 'rating', 'Rating', 1, 5); if ($v !== null) $cols['rating'] = $v; elseif ($isNew) $cols['rating'] = 5;
  $v = fw_text($d, 'productOrService', 'Product or service', 200); if ($v !== null) $cols['product_or_service'] = fw_null($v);
  $v = fw_text_must($d, 'content', 'Review text', 5000, $isNew, true); if ($v !== null) $cols['content'] = $v;
  $st = fw_enum_in($d, 'status', 'Status', FW_FEEDBACK_STATUS); if ($st !== null) $cols['status'] = $st; elseif ($isNew) $cols['status'] = 'Pending';
  $v = fw_bool_in($d, 'featured'); if ($v !== null) $cols['featured'] = $v; elseif ($isNew) $cols['featured'] = 0;
  if (($cols['status'] ?? null) === 'Rejected') $cols['featured'] = 0;       // a rejected review can never be featured
  if ($isNew) return fw_insert('feedback', $cols);
  fw_update('feedback', $id, $cols); return $id;
}
function fw_delete_feedback(int $id): void { fw_must_exist('feedback', $id, 'This review'); db_exec('DELETE FROM feedback WHERE id = ?', [$id]); }

/* ================================================================= SETTINGS / CONTENT */
function fw_save_settings(array $d): void {
  $spec = ['storeName' => ['Store name', 'text', 100], 'logo' => ['Logo', 'image'], 'currency' => ['Currency symbol', 'text', 8],
           'address' => ['Address', 'text', 300], 'phone' => ['Phone', 'text', 40], 'email' => ['E-mail', 'email'],
           'shippingFlat' => ['Flat shipping', 'num', 0, 1000000], 'freeShippingAbove' => ['Free shipping threshold', 'num', 0, 100000000],
           'taxPercent' => ['Tax %', 'num', 0, 100], 'adminName' => ['Admin name', 'text', 100], 'adminEmail' => ['Admin e-mail', 'email'],
           'upiId' => ['UPI ID', 'text', 100], 'upiName' => ['Payee name', 'text', 100], 'payQr' => ['Payment QR image', 'image'], 'payNote' => ['Payment note', 'text', 500]];
  foreach ($spec as $k => $s) {
    if (!fw_has($d, $k)) continue;
    $label = $s[0];
    switch ($s[1]) {
      case 'text':  $v = fw_text($d, $k, $label, $s[2]); break;
      case 'email': $v = fw_email_in($d, $k, $label); break;
      case 'image': $v = fw_image_in($d, $k, $label); break;
      default:      $v = fw_plain((float)fw_dec_in($d, $k, $label, (float)$s[2], (float)$s[3])); break;      // validated range, stored without trailing .00
    }
    if ($k === 'upiId' && $v !== '' && !preg_match('/^[A-Za-z0-9._-]{2,100}@[A-Za-z][A-Za-z0-9]{1,63}$/', (string)$v))
      throw new FwInvalid('Enter a valid UPI ID, for example name@bank', $k);
    if (in_array($k, ['upiId', 'upiName', 'payQr'], true)) {      // where customers send money: every change is written to the audit log
      $oldV = (string)db_val('SELECT setting_val FROM site_settings WHERE setting_key = ?', [$k]);
      if ($oldV !== (string)$v) { $a = admin_current(); audit($a ? (int)$a['id'] : null, 'payment_setting_changed', 'settings', null, ['key' => $k, 'from' => $oldV, 'to' => (string)$v]); }
    }
    if ($k === 'adminEmail' && (string)$v !== '') {               // the signed-in admin's own e-mail (password reset codes go there); only when the value really changed
      $oldE = (string)db_val("SELECT setting_val FROM site_settings WHERE setting_key = 'adminEmail'");
      $a = admin_current();
      if ($a && $oldE !== (string)$v) {
        try { $prevE = (string)db_val('SELECT email FROM admins WHERE id = ?', [(int)$a['id']]); db_exec('UPDATE admins SET email = ? WHERE id = ?', [(string)$v, (int)$a['id']]); audit((int)$a['id'], 'admin_email_changed', 'admins', (int)$a['id'], ['from' => $prevE, 'to' => (string)$v]); }
        catch (Throwable $e) { error_log('[furniworld] admins.email not saved (run step9-admin-email.sql): ' . $e->getMessage()); }
      }
    }
    db_exec('INSERT INTO site_settings (setting_key, setting_val) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_val = VALUES(setting_val)', [$k, (string)$v]);
  }
}
/** The whole "website content" object (texts, lists, theme ...). Each top-level key is one row; keys that are no longer present are removed. */
function fw_save_content($obj): void {
  if (!is_object($obj)) throw new FwInvalid('The content is not valid');
  $keys = []; $total = 0;
  foreach (get_object_vars($obj) as $k => $v) {
    $k = (string)$k;
    if (!preg_match('/^[A-Za-z0-9_.\-]{1,150}$/', $k)) throw new FwInvalid('The content contains an invalid section name');
    $json = json_encode($v, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if ($json === false) throw new FwInvalid('The content could not be saved (invalid characters)');
    $total += strlen($json);
    if ($total > 3000000) throw new FwInvalid('The content is too large');
    db_exec('INSERT INTO site_content (content_key, content_val) VALUES (?, ?) ON DUPLICATE KEY UPDATE content_val = VALUES(content_val)', [$k, $json]);
    $keys[] = $k;
  }
  if ($keys) db_exec('DELETE FROM site_content WHERE content_key NOT IN (' . db_placeholders(count($keys)) . ')', $keys);
  else db_exec('DELETE FROM site_content');
}

/* ================================================================== MEDIA: replace an image everywhere */
/**
 * Swap one image path for another in EVERY place the website uses it (products, projects, categories, services, gallery,
 * team, logo / payment QR in the settings, and inside the website-content texts). Returns how many places changed.
 * The old file is left on disk (other pages, past orders or backups may still point to it).
 */
function fw_replace_image(array $d): int {
  $old = (isset($d['old']) && is_string($d['old'])) ? trim($d['old']) : '';
  $new = (isset($d['new']) && is_string($d['new'])) ? trim($d['new']) : '';
  if ($old === '' || $new === '') throw new FwInvalid('Choose the image to replace and the new image');
  if (!fw_image_shape_ok($old)) throw new FwInvalid('The image to replace is not valid', 'old');
  $new = fw_check_image($new, 'The new image', 'new');
  if ($old === $new) return 0;

  $count = 0;
  foreach ([['product_images', 'path'], ['project_images', 'path'], ['projects', 'cover_image'], ['categories', 'image'],
            ['categories', 'fallback_image'], ['services', 'image'], ['gallery_items', 'image'], ['team_members', 'photo']] as $tc) {
    $count += db_exec('UPDATE ' . db_ident($tc[0]) . ' SET ' . db_ident($tc[1]) . ' = ? WHERE ' . db_ident($tc[1]) . ' = ?', [$new, $old]);
  }
  $count += db_exec("UPDATE site_settings SET setting_val = ? WHERE setting_key IN ('logo', 'payQr') AND setting_val = ?", [$new, $old]);
  /* texts/lists of the content editor are stored as JSON: replace the quoted string (with and without escaped slashes) */
  foreach ([JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES, JSON_UNESCAPED_UNICODE] as $flags) {
    $needle = json_encode($old, $flags); $repl = json_encode($new, $flags);
    if ($needle === false || $repl === false || $needle === $repl) continue;
    $count += (int)db_val('SELECT COALESCE(SUM((LENGTH(content_val) - LENGTH(REPLACE(content_val, ?, ?))) / LENGTH(?)), 0) FROM site_content WHERE INSTR(content_val, ?) > 0', [$needle, '', $needle, $needle]);
    db_exec('UPDATE site_content SET content_val = REPLACE(content_val, ?, ?) WHERE INSTR(content_val, ?) > 0', [$needle, $repl, $needle]);
  }
  return $count;
}

/* ===================================================================== dispatcher */
/**
 * @param mixed $data  array (assoc) for create/update/save; for coll=content an object (stdClass)
 * @return array ['id'=>?string, 'item'=>?array, 'refresh'=>[coll=>data], 'warnings'=>[]]
 */
function fw_write(string $op, string $coll, ?int $id, $data, array $admin): array {
  if ($coll === 'media') {                                           // image tools (not a table): replace an image everywhere
    if ($op !== 'replace_image') throw new FwUnsupported('Unknown media action');
    if (!is_array($data)) throw new FwInvalid('Invalid data');
    $count = db_transaction(function () use ($data) { return fw_replace_image($data); });
    $refresh = [];
    if ($count > 0) foreach (['categories', 'products', 'services', 'projects', 'gallery', 'team', 'settings', 'content'] as $n) $refresh[$n] = fw_load_for_admin($n, $admin);
    return ['id' => null, 'item' => null, 'count' => $count, 'refresh' => $refresh, 'warnings' => []];
  }
  if (!isset(FW_REFRESH[$coll])) throw new FwUnsupported("Saving \"$coll\" from the admin panel is not available yet");
  $isObj = in_array($coll, ['settings', 'content'], true);
  if ($isObj && $op !== 'save') throw new FwInvalid('This section is saved as a whole');
  if (!$isObj && !in_array($op, ['create', 'update', 'delete'], true)) throw new FwInvalid('Unknown action');
  /* records that visitors create themselves: the admin may only do what is listed here */
  $allowed = ['orders' => ['update'], 'inquiries' => ['update', 'delete'], 'careers' => ['update', 'delete'], 'vendors' => ['update', 'delete'],
              'customers' => ['update', 'delete'], 'newsletter' => ['delete']];
  if (isset($allowed[$coll]) && !in_array($op, $allowed[$coll], true))
    throw new FwInvalid($coll === 'orders' ? 'Orders can only have their status changed, and cannot be deleted' : 'This kind of record is created by visitors and cannot be created here');
  if (in_array($op, ['update', 'delete'], true) && $id === null) throw new FwInvalid('Missing record id');
  if ($op !== 'delete' && !$isObj && !is_array($data)) throw new FwInvalid('Invalid data');
  if ($coll === 'settings' && !is_array($data)) throw new FwInvalid('Invalid data');

  $savers  = ['categories' => 'fw_save_category', 'products' => 'fw_save_product', 'services' => 'fw_save_service', 'projects' => 'fw_save_project',
              'gallery' => 'fw_save_gallery', 'team' => 'fw_save_team', 'feedback' => 'fw_save_feedback', 'orders' => 'fw_save_order',
              'inquiries' => 'fw_save_inquiry', 'careers' => 'fw_save_career', 'vendors' => 'fw_save_vendor', 'customers' => 'fw_save_customer'];
  $deleters = ['categories' => 'fw_delete_category', 'products' => 'fw_delete_product', 'services' => 'fw_delete_service', 'projects' => 'fw_delete_project',
               'gallery' => 'fw_delete_gallery', 'team' => 'fw_delete_team', 'feedback' => 'fw_delete_feedback',
               'inquiries' => 'fw_delete_inquiry', 'careers' => 'fw_delete_career', 'vendors' => 'fw_delete_vendor', 'customers' => 'fw_delete_customer', 'newsletter' => 'fw_delete_subscriber'];

  $savedId = db_transaction(function () use ($op, $coll, $id, $data, $isObj, $savers, $deleters) {
    if ($coll === 'settings') { fw_save_settings($data); return null; }
    if ($coll === 'content')  { fw_save_content($data); return null; }
    if ($op === 'delete')     { $deleters[$coll]($id); return $id; }
    return $savers[$coll]($op === 'create' ? null : $id, $data);
  });

  if ($coll === 'orders') fw_order_flush_mails();                  // buyer e-mails go out only after the change is safely saved

  /* reload everything the browser shows that may have changed */
  $refresh = [];
  foreach (FW_REFRESH[$coll] as $name) $refresh[$name] = fw_load_for_admin($name, $admin);
  $item = null;
  if ($savedId !== null && $op !== 'delete' && is_array($refresh[$coll] ?? null)) {
    foreach ($refresh[$coll] as $row) if (isset($row['id']) && $row['id'] === (string)$savedId) { $item = $row; break; }
  }
  return ['id' => $savedId !== null ? (string)$savedId : null, 'item' => $item, 'refresh' => $refresh, 'warnings' => fw_warn()];
}
function fw_load_for_admin(string $name, array $admin) {
  switch ($name) {
    case 'categories': return fw_categories();
    case 'products':   return fw_products(true);
    case 'services':   return fw_services(true);
    case 'projects':   return fw_projects(true);
    case 'gallery':    return fw_gallery();
    case 'team':       return fw_team();
    case 'feedback':   return fw_feedback(true);
    case 'orders':     return fw_orders();
    case 'inquiries':  return fw_inquiries();
    case 'careers':    return fw_careers();
    case 'vendors':    return fw_vendors();
    case 'customers':  return fw_customers();
    case 'newsletter': return fw_newsletter();
    case 'content':    return fw_content();
    case 'settings':   $s = fw_settings(true); if (empty($s->adminName)) $s->adminName = $admin['name']; return $s;
  }
  throw new FwUnsupported("Unknown collection $name");
}