import { normalizeCatalog, normalizeProduct } from '../catalog-model.js';

export const decodeUtf8 = value => new TextDecoder().decode(Uint8Array.from(atob(value.replace(/\s/g, '')), char => char.charCodeAt(0)));
export const encodeUtf8 = value => {
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  for (let index = 0; index < bytes.length; index += 8192) binary += String.fromCharCode(...bytes.subarray(index, index + 8192));
  return btoa(binary);
};

export class GitHubCatalog {
  #token;
  #connected = false;
  #author = null;
  constructor(settings, token, fetcher = (url, options) => globalThis.fetch(url, options)) {
    if (!/^[a-zA-Z0-9-]+$/.test(settings.owner) || !/^[a-zA-Z0-9._-]+$/.test(settings.repository)
      || settings.branch !== 'main' || settings.catalogPath !== 'content/products.json') throw new Error('Invalid studio settings');
    this.settings = settings;
    this.base = '/repos/' + settings.owner + '/' + settings.repository;
    this.fetcher = fetcher;
    this.#token = token;
  }
  disconnect() { this.#token = ''; this.#connected = false; this.#author = null; }
  async request(path, method = 'GET', body) {
    if (!this.#token) throw new Error('Connect to GitHub first');
    if (path !== '/user' && path !== this.base && !path.startsWith(this.base + '/')) throw new Error('Request outside the selected repository');
    const response = await this.fetcher('https://api.github.com' + path, {
      method, credentials: 'omit', cache: 'no-store', redirect: 'error',
      headers: { Authorization: 'Bearer ' + this.#token, Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json', 'X-GitHub-Api-Version': '2022-11-28' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 401) throw new Error('Your GitHub token is invalid or expired. Connect again with a valid token.');
      if (response.status === 403) throw new Error('GitHub denied this request. Give the token Contents: read and write for the SHORESH repository.');
      if (response.status === 404) throw new Error('The repository or file was not found. Check that the token has access to SHORESH.');
      if (response.status === 409 || response.status === 422) throw new Error('The repository changed while saving, or its branch is protected. Reload the catalog and try again.');
      throw new Error('GitHub could not complete the request (' + response.status + ').');
    }
    return data;
  }
  async connect() {
    const user = await this.request('/user');
    if (user.login?.toLowerCase() !== this.settings.owner.toLowerCase()) {
      this.disconnect(); throw new Error('This studio is for ' + this.settings.owner + '. Use a token from that GitHub account.');
    }
    const repo = await this.request(this.base);
    if (repo.permissions?.push === false) throw new Error('This account cannot edit the SHORESH repository.');
    const snapshot = await this.readSnapshot();
    if (Number.isSafeInteger(user.id)) this.#author = { name: user.login, email: user.id + '+' + user.login + '@users.noreply.github.com' };
    this.#connected = true;
    return { login: user.login, snapshot };
  }
  async readSnapshot() {
    const ref = await this.request(this.base + '/git/ref/heads/main');
    const commit = await this.request(this.base + '/git/commits/' + ref.object.sha);
    let file = await this.request(this.base + '/contents/content/products.json?ref=' + encodeURIComponent(ref.object.sha));
    if (file.encoding !== 'base64') file = await this.request(this.base + '/git/blobs/' + file.sha);
    if (file.encoding !== 'base64' || typeof file.content !== 'string') throw new Error('Could not read the product catalog.');
    const catalog = normalizeCatalog(JSON.parse(decodeUtf8(file.content)));
    return { head: ref.object.sha, tree: commit.tree.sha, catalog };
  }
  async saveProduct(input, { original = null, photo = null } = {}) {
    if (this.settings.catalogWritesEnabled === false) throw new Error('Catalog publication is disabled in this review. Main remains unchanged.');
    if (!this.#connected) throw new Error('Connect to your GitHub account before saving.');
    const product = normalizeProduct(input);
    const snapshot = await this.readSnapshot();
    const existing = snapshot.catalog.products.find(item => item.id === product.id);
    if (original) {
      if (!existing || JSON.stringify(existing) !== JSON.stringify(normalizeProduct(original))) {
        throw new Error('This product was edited elsewhere. Reload the catalog before saving so those changes are preserved.');
      }
    } else if (existing) throw new Error('This product ID already exists. Reload the catalog and edit the existing product.');
    const next = normalizeCatalog({ version: 1, products: existing
      ? snapshot.catalog.products.map(item => item.id === product.id ? product : item)
      : [...snapshot.catalog.products, product] });
    const entries = [];
    if (photo) {
      const allowedPath = new RegExp('^assets/products/' + product.id + '-[a-zA-Z0-9-]+[.]webp$');
      if (!allowedPath.test(photo.path) || product.image.src !== './' + photo.path
        || typeof photo.base64 !== 'string' || photo.base64.length > 5000000
        || !/^[A-Za-z0-9+/]+={0,2}$/.test(photo.base64)) throw new Error('Invalid product photo');
      const signature = atob(photo.base64.slice(0, 24));
      if (!signature.startsWith('RIFF') || signature.slice(8, 12) !== 'WEBP') throw new Error('Use a WebP product photo');
      const imageBlob = await this.request(this.base + '/git/blobs', 'POST', { content: photo.base64, encoding: 'base64' });
      entries.push({ path: photo.path, mode: '100644', type: 'blob', sha: imageBlob.sha });
    }
    const catalogBlob = await this.request(this.base + '/git/blobs', 'POST', {
      content: encodeUtf8(JSON.stringify(next, null, 2) + '\n'), encoding: 'base64',
    });
    entries.push({ path: this.settings.catalogPath, mode: '100644', type: 'blob', sha: catalogBlob.sha });
    const tree = await this.request(this.base + '/git/trees', 'POST', { base_tree: snapshot.tree, tree: entries });
    const commit = await this.request(this.base + '/git/commits', 'POST', {
      message: (existing ? 'Update product: ' : 'Add product: ') + (product.title.en || product.title.he).replace(/[\r\n]/g, ' '),
      tree: tree.sha, parents: [snapshot.head],
      ...(this.#author ? { author: this.#author, committer: this.#author } : {}),
    });
    await this.request(this.base + '/git/refs/heads/main', 'PATCH', { sha: commit.sha, force: false });
    return { catalog: next, product, commit: commit.sha };
  }
}
