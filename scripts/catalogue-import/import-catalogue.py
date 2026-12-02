"""Import the user-supplied Drive folder and build local catalogue assets."""
import concurrent.futures
import json
import re
import subprocess
from pathlib import Path

root = Path(__file__).resolve().parents[1]
files = json.loads((Path(__file__).with_name('catalogue-source-files.json')).read_text())
originals = root.parent / 'Catalogue & Design samples/drive-originals'
originals.mkdir(parents=True, exist_ok=True)
assets = root / 'dist/assets/supplied'
assets.mkdir(parents=True, exist_ok=True)

def fetch(item):
    target = originals / item['name']
    if not target.exists():
        subprocess.run(['curl', '-sSL', '--fail', '--retry', '2', '--max-time', '180',
            f"https://drive.usercontent.google.com/download?id={item['id']}&export=download", '-o', str(target)], check=True)
    head = target.read_bytes()[:8]
    if head.startswith(b'<!') or head.startswith(b'<html'):
        import urllib.parse
        page = target.read_text()
        fields = dict(re.findall(r'type="hidden" name="([^"]+)" value="([^"]+)"', page))
        if fields.get('id') != item['id'] or fields.get('confirm') != 't':
            raise ValueError('Download returned HTML: ' + item['name'])
        subprocess.run(['curl', '-sSL', '--fail', '--retry', '2', '--max-time', '240',
            'https://drive.usercontent.google.com/download?' + urllib.parse.urlencode(fields), '-o', str(target)], check=True)
        head = target.read_bytes()[:8]
        if head.startswith(b'<!') or head.startswith(b'<html'): raise ValueError('Download confirmation failed: ' + item['name'])
    slug = re.sub(r'[^a-z0-9]+', '-', target.stem.lower()).strip('-')
    is_pdf = target.suffix.lower() == '.pdf'
    dest = assets / (slug + ('.pdf' if is_pdf else '.jpg'))
    if is_pdf:
        if not head.startswith(b'%PDF'): raise ValueError('Invalid PDF: ' + item['name'])
        dest.write_bytes(target.read_bytes())
        subprocess.run(['sips', '-s', 'format', 'jpeg', '-Z', '700', str(dest), '--out', str(assets / (slug + '-cover.jpg'))], check=True, stdout=subprocess.DEVNULL)
    else:
        subprocess.run(['sips', '-m', '/System/Library/ColorSync/Profiles/sRGB Profile.icc', '-s', 'format', 'jpeg', '-s', 'formatOptions', '78', '-Z', '1400', str(target), '--out', str(dest)], check=True, stdout=subprocess.DEVNULL)
        thumb = assets / (slug + '-thumb.jpg')
        subprocess.run(['sips', '-Z', '320', str(dest), '--out', str(thumb)], check=True, stdout=subprocess.DEVNULL)
    return {**item, 'path': 'assets/supplied/' + dest.name, 'slug': slug, 'kind': 'catalogue' if is_pdf else 'artwork' if 'BRAVIA' in item['name'] else 'sample'}

with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
    imported = list(pool.map(fetch, files))
old = {'607': ('Warm woodgrain', 'Woodgrains'), '216': ('Woven neutral', 'Abstract & fabric'), '104': ('Pale neutral', 'Solid colours'), 'b-506': ('Blue mineral', 'Stone & marble')}
products = []
for item in imported:
    if item['kind'] != 'sample': continue
    code = Path(item['name']).stem
    name, group = old.get(item['slug'], ('Sample ' + code, 'Supplied samples'))
    products.append({'id': item['slug'], 'source': code, 'name': name, 'group': group, 'categoryId': 'laminates', 'brandId': 'bravia' if item['slug'] in old else 'unassigned', 'image': item['path'], 'thumbnail': item['path'].replace('.jpg', '-thumb.jpg'), 'status': 'Published', 'sourceFileId': item['id'], 'description': 'Original supplied surface sample. Confirm specifications and availability.', 'finishes': ['To be confirmed']})
catalogues = [{'id': x['slug'], 'name': Path(x['name']).stem, 'brand': 'Supplied catalogue', 'brandId': 'unassigned', 'categoryId': 'laminates', 'file': x['path'], 'cover': x['path'].replace('.pdf', '-cover.jpg'), 'productIds': [], 'download': True} for x in imported if x['kind'] == 'catalogue']
directory = json.loads((Path(__file__).with_name('catalogue-directory.json')).read_text())
seed = {**directory, 'version': 1, 'products': products, 'catalogues': catalogues, 'files': imported}
(root / 'dist/catalogue-seed.json').write_text(json.dumps(seed, indent=2))
print(f'Imported {len(imported)} files: {len(products)} samples, {len(catalogues)} PDFs, {sum(x["kind"] == "artwork" for x in imported)} artwork.')
