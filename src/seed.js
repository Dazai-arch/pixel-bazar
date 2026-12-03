const { pool, waitForDb, withStartupLock, migrate } = require('./db');

const CATEGORIES = [
  ['games', 'Games', 'Digital keys and boxed editions', 1],
  ['keyboards', 'Keyboards', 'Mechanical boards, switches and keycaps', 2],
  ['figures', 'Figures', 'Scale figures and collectibles', 3],
  ['anime', 'Anime merch', 'Posters, apparel and acrylic stands', 4],
  ['accessories', 'Accessories', 'Mice, desk mats, headsets and cables', 5],
  ['merch', 'Gaming merch', 'Tees, hoodies, mugs and pins', 6]
];

// [category, slug, name, brand, price, mrp, stock, featured, tag, description, specs]  (prices in rupees)
const P = [
  ['games', 'starfall-tactics', 'Starfall Tactics', 'Orbit Forge', 1499, 1999, 60, true, 'Bestseller', 'Turn-based space fleet battles with a 40-hour campaign and online ladder.', { Platform: 'PC (Steam key)', Genre: 'Strategy', Players: '1 - 2' }],
  ['games', 'lantern-keep', 'Lantern Keep', 'Moth Studio', 999, 1299, 80, false, null, 'A cosy dungeon crawler where you run an inn between runs.', { Platform: 'PC (Steam key)', Genre: 'Roguelite', Players: '1' }],
  ['games', 'neon-circuit-gp', 'Neon Circuit GP', 'Apex Pixel', 2299, 2999, 35, true, 'New', 'Arcade racing across rain-soaked cyberpunk cities with split-screen for four.', { Platform: 'PS5 (boxed)', Genre: 'Racing', Players: '1 - 4' }],
  ['games', 'ronin-ember', 'Ronin Ember', 'Kusa Games', 3199, 3999, 25, true, null, 'Duel-based samurai action with a hand-painted world.', { Platform: 'Switch (boxed)', Genre: 'Action', Players: '1' }],
  ['games', 'pocket-farmers', 'Pocket Farmers', 'Turnip Labs', 599, 799, 120, false, 'Under 600', 'Relaxed farming and crafting with co-op for friends.', { Platform: 'PC (Steam key)', Genre: 'Simulation', Players: '1 - 4' }],
  ['games', 'void-signal', 'Void Signal', 'Orbit Forge', 1799, 2299, 4, false, 'Low stock', 'First-person horror on a derelict research station.', { Platform: 'Xbox (boxed)', Genre: 'Horror', Players: '1' }],
  ['keyboards', 'nimbus-75', 'Nimbus 75 Hot-swap Keyboard', 'Keyforge', 8999, 10999, 28, true, 'Bestseller', 'Gasket-mounted 75% board with a PBT keycap set and pre-lubed linear switches.', { Layout: '75% (82 keys)', Switches: 'Linear, hot-swap', Connectivity: 'USB-C, Bluetooth, 2.4 GHz', Case: 'Aluminium' }],
  ['keyboards', 'tactile-60', 'Tactile 60 Mini Board', 'Keyforge', 5499, 6999, 40, false, null, 'Compact 60% with tactile switches and per-key RGB.', { Layout: '60% (61 keys)', Switches: 'Tactile, hot-swap', Connectivity: 'USB-C', Case: 'ABS' }],
  ['keyboards', 'orbit-tkl', 'Orbit TKL Wireless', 'Clackworks', 11999, 14999, 15, true, 'New', 'Tenkeyless wireless keyboard with a knob, south-facing RGB and 4000 mAh battery.', { Layout: 'TKL (87 keys)', Switches: 'Clicky', Connectivity: 'Bluetooth, 2.4 GHz', Battery: '4000 mAh' }],
  ['keyboards', 'sakura-keycaps', 'Sakura Keycap Set (130 keys)', 'Capsule', 2999, 3999, 55, false, null, 'Cherry-profile PBT dye-sub keycaps in pink and cream.', { Profile: 'Cherry', Material: 'PBT dye-sub', Keys: '130' }],
  ['keyboards', 'thock-switches-70', 'Thock Linear Switches (70 pcs)', 'Clackworks', 1999, 2499, 90, false, null, 'Factory-lubed 45 g linear switches, five-pin.', { Type: 'Linear', Force: '45 g', Pack: '70 switches' }],
  ['keyboards', 'coiled-cable', 'Coiled USB-C Aviator Cable', 'Capsule', 1299, 1699, 3, false, 'Low stock', 'Handmade coiled cable with a detachable aviator connector.', { Length: '1.8 m', Connector: 'USB-C', Colour: 'Lavender' }],
  ['figures', 'ember-knight-figure', 'Ember Knight 1/7 Scale Figure', 'Hobby Hoard', 7499, 8999, 12, true, 'Limited', 'Detailed PVC figure with a magnetic cape and display base.', { Scale: '1/7', Height: '24 cm', Material: 'PVC' }],
  ['figures', 'sakura-mage-figure', 'Sakura Mage Chibi Figure', 'Hobby Hoard', 2499, 2999, 45, false, null, 'Chibi mage with a swappable staff and three face plates.', { Scale: 'Chibi', Height: '11 cm', Material: 'PVC' }],
  ['figures', 'mecha-aegis-kit', 'Mecha Aegis Model Kit', 'Brickline', 3999, 4999, 30, true, null, 'Snap-fit robot kit with 60+ points of articulation, no glue needed.', { Scale: '1/100', Parts: '210', Skill: 'Beginner' }],
  ['figures', 'mini-slime-set', 'Mini Slime Collectibles (blind box)', 'Brickline', 599, 699, 150, false, 'Under 600', 'Blind-box series of six squishy slime characters.', { Pack: '1 random of 6', Height: '6 cm' }],
  ['figures', 'dragon-tamer-statue', 'Dragon Tamer Statue', 'Gilded Shelf', 15999, 18999, 5, false, 'Low stock', 'Resin statue, hand-painted, numbered edition of 500.', { Height: '32 cm', Material: 'Resin', Edition: '500 pcs' }],
  ['anime', 'neon-ronin-hoodie', 'Neon Ronin Hoodie', 'Studio Kitsune', 2799, 3499, 50, true, 'New', 'Heavyweight 380 GSM hoodie with a glow-print back graphic.', { Fabric: 'Cotton fleece', Fit: 'Oversized', Sizes: 'S - XXL' }],
  ['anime', 'moon-festival-poster', 'Moon Festival Poster Set (A3 x 3)', 'Studio Kitsune', 799, 999, 100, false, null, 'Three A3 matte art prints on 250 GSM paper.', { Size: 'A3 (297 x 420 mm)', Paper: '250 GSM matte', Pack: '3 prints' }],
  ['anime', 'acrylic-stand-duo', 'Acrylic Stand Duo', 'Kawaii Crate', 699, 899, 140, false, 'Under 700', 'Two double-sided acrylic stands for your desk or shelf.', { Height: '14 cm', Material: 'Acrylic', Pack: '2 stands' }],
  ['anime', 'spirit-fox-tote', 'Spirit Fox Tote Bag', 'Kawaii Crate', 899, 1199, 85, false, null, 'Canvas tote with a zip pocket and a printed fox spirit.', { Material: 'Canvas', Capacity: '14 L', Pocket: 'Inner zip' }],
  ['anime', 'katana-desk-lamp', 'Katana LED Desk Lamp', 'Studio Kitsune', 3499, 4299, 18, true, null, 'Edge-lit acrylic lamp with 16 colours and a USB-C plug.', { Power: 'USB-C 5V', Modes: '16 colours', Height: '28 cm' }],
  ['accessories', 'glide-pro-mouse', 'Glide Pro Wireless Mouse', 'Vector', 4999, 5999, 35, true, 'Bestseller', 'Lightweight 58 g wireless mouse with a 26K DPI sensor.', { Weight: '58 g', Sensor: '26,000 DPI', Battery: '90 hours' }],
  ['accessories', 'xl-desk-mat-aurora', 'XL Desk Mat - Aurora', 'Vector', 1499, 1999, 70, false, null, 'Stitched-edge desk mat with a smooth speed surface.', { Size: '900 x 400 mm', Thickness: '4 mm', Base: 'Non-slip rubber' }],
  ['accessories', 'echo-headset', 'Echo 7.1 Gaming Headset', 'Soundbyte', 5999, 7499, 22, false, null, 'Closed-back headset with a detachable boom mic and memory-foam pads.', { Drivers: '50 mm', Connectivity: 'USB-C, 3.5 mm', Weight: '290 g' }],
  ['accessories', 'pad-controller', 'Pad X Wireless Controller', 'Vector', 3299, 3999, 40, false, null, 'Hall-effect sticks, remappable back paddles, 40-hour battery.', { Connectivity: 'Bluetooth, USB-C', Battery: '40 hours', Compatibility: 'PC, Android' }],
  ['accessories', 'monitor-light-bar', 'Monitor Light Bar', 'Soundbyte', 2199, 2799, 60, false, null, 'Asymmetric light bar that cuts screen glare.', { Colour: '2700 - 6500 K', Power: 'USB-A', Clamp: 'Up to 35 mm bezel' }],
  ['merch', 'pixel-heart-tee', 'Pixel Heart Tee', 'Bazaar Basics', 899, 1199, 120, false, null, 'Soft combed-cotton tee with a pixel heart print.', { Fabric: '100% cotton', Fit: 'Regular', Sizes: 'S - XXL' }],
  ['merch', 'respawn-mug', 'Respawn Ceramic Mug', 'Bazaar Basics', 499, 699, 160, false, 'Under 500', 'Heat-changing mug that reveals a respawn timer.', { Capacity: '350 ml', Material: 'Ceramic', Care: 'Dishwasher safe' }],
  ['merch', 'enamel-pin-pack', 'Enamel Pin Pack (6)', 'Bazaar Basics', 599, 799, 130, false, null, 'Six hard-enamel pins: controller, heart, sword and more.', { Pack: '6 pins', Size: '30 mm', Finish: 'Hard enamel' }],
  ['merch', 'level-up-hoodie', 'Level Up Zip Hoodie', 'Bazaar Basics', 2599, 3199, 45, true, null, 'Zip-through hoodie with an embroidered level badge.', { Fabric: 'Cotton blend', Fit: 'Regular', Sizes: 'S - XXL' }]
];

async function seed() {
  for (const [slug, name, blurb, sort] of CATEGORIES) {
    await pool.query(
      'INSERT INTO categories (slug, name, blurb, sort) VALUES ($1,$2,$3,$4) ON CONFLICT (slug) DO NOTHING',
      [slug, name, blurb, sort]
    );
  }
  const { rows } = await pool.query('SELECT id, slug FROM categories');
  const cat = Object.fromEntries(rows.map((r) => [r.slug, r.id]));
  for (const [c, slug, name, brand, price, mrp, stock, featured, tag, desc, specs] of P) {
    await pool.query(
      `INSERT INTO products (category_id, slug, name, brand, description, price_paise, mrp_paise, stock, rating, featured, tag, specs)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) ON CONFLICT (slug) DO NOTHING`,
      [cat[c], slug, name, brand, desc, price * 100, mrp * 100, stock, (4 + (slug.length % 10) / 10).toFixed(1), featured, tag, JSON.stringify(specs)]
    );
  }
}

async function seedIfEmpty() {
  const { rows } = await pool.query('SELECT count(*)::int AS n FROM products');
  if (rows[0].n === 0) {
    await seed();
    console.log('[seed] catalogue loaded');
  }
}

module.exports = { seed, seedIfEmpty };

if (require.main === module) {
  (async () => {
    await waitForDb();
    await withStartupLock(async () => { await migrate(); await seed(); });
    console.log('[seed] done');
    await pool.end();
  })().catch((e) => { console.error(e); process.exit(1); });
}
