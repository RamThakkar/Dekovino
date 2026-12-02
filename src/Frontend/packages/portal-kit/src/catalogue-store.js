// One browser-local catalogue for Customer, Admin and Designer.
const KEY = 'dk-shared-catalogue-v1';
const listeners = new Set();
const root = new URL(location.pathname.replace(/(?:admin|designer|client|dealer)\/(?:index\.html)?$/, '').replace(/index\.html$/, ''), location.origin);
export const assetUrl = path => path ? new URL(path, root).href : '';
let snapshot = { version: 1, products: [], banners: [], catalogues: [], categories: [], brands: [] };
let loaded = false;
const urls = new Map();
function database() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('dk-catalogue-assets', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('images');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function readImage(id) {
  if (urls.has(id)) return urls.get(id);
  const db = await database();
  try { return await new Promise((resolve, reject) => {
    const request = db.transaction('images').objectStore('images').get(id);
    request.onsuccess = () => { const url = request.result ? URL.createObjectURL(request.result) : ''; urls.set(id, url); resolve(url); };
    request.onerror = () => reject(request.error);
  }); } finally { db.close(); }
}
export async function saveImage(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Choose a JPG, PNG or WebP image.');
  if (file.size > 12 * 1024 * 1024) throw new Error('Choose an image smaller than 12 MB.');
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas'); canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height); bitmap.close();
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', .85));
  if (!blob) throw new Error('This image could not be processed.');
  const id = 'image-' + crypto.randomUUID(); const db = await database();
  try { await new Promise((resolve, reject) => { const tx = db.transaction('images', 'readwrite'); tx.objectStore('images').put(blob, id); tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); }); } finally { db.close(); }
  return 'asset:' + id;
}
async function resolveRows(rows) {
  return Promise.all(rows.map(async row => ({ ...row, image: row.image?.startsWith('asset:') ? await readImage(row.image.slice(6)) : assetUrl(row.image), thumbnail: row.thumbnail ? assetUrl(row.thumbnail) : undefined })));
}
export async function readCatalogue() {
  await ready;
  return { ...snapshot, products: await resolveRows(snapshot.products), banners: await resolveRows(snapshot.banners) };
}
export function rawCatalogue() { return structuredClone(snapshot); }
export function subscribe(callback) { listeners.add(callback); return () => { listeners.delete(callback); }; }
function publish() { for (const callback of listeners) callback(); }
export function saveRecord(kind, record) {
  if (!loaded) throw new Error('The catalogue is still loading. Please retry.');
  // Read the latest committed rows so an older open tab cannot overwrite edits.
  const latest = JSON.parse(localStorage.getItem(KEY) || 'null') || snapshot;
  const rows = latest[kind]; const previous = rows.find(row => row.id === record.id);
  if (kind === 'products' && record.status !== 'Removed') {
    const category = latest.categories.find(item => item.id === record.categoryId);
    const brand = latest.brands.find(item => item.id === record.brandId);
    if (!category || !brand || !brand.categoryIds.includes(category.id)) throw new Error('Choose a valid category and brand.');
  }
  const saved = { ...record, updatedAt: new Date().toISOString() };
  const next = { ...latest, [kind]: previous ? rows.map(row => row.id === record.id ? { ...row, ...saved } : row) : [...rows, saved] };
  localStorage.setItem(KEY, JSON.stringify(next)); snapshot = next; publish();
}
export function removeRecord(kind, id) { const row = snapshot[kind].find(item => item.id === id); if (row) saveRecord(kind, { id, status: 'Removed' }); }
export const ready = (async () => {
  const response = await fetch(assetUrl('catalogue-seed.json'));
  if (!response.ok) throw new Error('The supplied catalogue could not load. Reload to retry.');
  const seed = await response.json();
  let stored; try { stored = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { stored = null; }
  snapshot = stored?.version === 1 && Array.isArray(stored.products) && Array.isArray(stored.banners) ? stored : {
    version: 1, products: seed.products, catalogues: seed.catalogues,
    banners: [{ id: 'supplied-welcome', name: 'Find the finish that makes the room.', title: 'Find the finish that makes the room.', body: 'Explore the supplied surface samples and picture them in your room.', href: '#designs', action: 'Browse supplied samples', image: 'assets/interior.jpg', sequence: 1, status: 'Published', expires: '' }]
  };
  // Upgrade existing browser catalogues without resetting edits, assets or statuses.
  snapshot.categories = seed.categories;
  snapshot.brands = seed.brands;
  if (!snapshot.brandMappingRevision) {
    snapshot.products = snapshot.products.map(row => {
      if (['104', '216', '607', 'b-506'].includes(row.id) && (!row.categoryId || row.categoryId === 'laminates') && (!row.brandId || row.brandId === 'unassigned')) return { ...row, categoryId: 'laminates', brandId: 'bravia' };
      return { ...row, categoryId: row.categoryId || 'laminates', brandId: row.brandId || 'unassigned' };
    });
    snapshot.brandMappingRevision = 1;
  }
  localStorage.setItem(KEY, JSON.stringify(snapshot)); loaded = true; return snapshot;
})();
addEventListener('storage', event => { if (event.key === KEY && event.newValue) { try { const next = JSON.parse(event.newValue); if (next.version === 1 && Array.isArray(next.products) && Array.isArray(next.banners)) { snapshot = next; publish(); } } catch { /* Retain the last valid snapshot. */ } } });
// Local proof images and catalogue PDFs share the existing IndexedDB asset store.
export async function resolveAsset(value) { return value?.startsWith('asset:') ? readImage(value.slice(6)) : assetUrl(value); }
export async function savePDF(file) {
  if (file.type !== 'application/pdf' || !file.name.toLowerCase().endsWith('.pdf')) throw new Error('Choose a PDF file.');
  if (!file.size || file.size > 10 * 1024 * 1024) throw new Error('Choose a PDF of up to 10 MB.');
  const header = new Uint8Array(await file.slice(0,5).arrayBuffer());
  if (String.fromCharCode(...header) !== '%PDF-') throw new Error('This file is not a valid PDF.');
  const id='pdf-'+crypto.randomUUID(), db=await database();
  try { await new Promise((resolve,reject)=>{const tx=db.transaction('images','readwrite');tx.objectStore('images').put(file,id);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);}); } finally {db.close();}
  return 'asset:'+id;
}
