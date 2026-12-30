// 先运行 node scripts/build-search.mjs，再运行 node --test scripts/check-locales.mjs。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {routes, preferredLocale, defaultLocale, suggestedLanguages} from '../js/language-order.mjs';

test('浏览器优先、简繁合并、地区匹配和英文回退', () => {
  const browser = preferredLocale({language:'zh-CN', languages:['zh-CN','fr']});
  assert.equal(browser, 'zh');
  assert.equal(preferredLocale({language:'zh-Hant-HK'}), 'tw');
  assert.equal(preferredLocale({language:'xx', languages:['xx','ja-JP']}), 'ja');
  assert.equal(defaultLocale('HK'), 'tw');
  assert.equal(defaultLocale('JP'), 'ja');
  assert.equal(defaultLocale(''), 'en');
  const supported = keys => new Set(keys.filter(key => Object.hasOwn(routes,key)));
  assert.deepEqual(suggestedLanguages('tw',browser,'CH'), supported(['zh','de','fr','it','en']));
  assert.deepEqual(suggestedLanguages('fr','ko','JP'), supported(['fr','ko','ja','en']));
  assert.deepEqual(suggestedLanguages('en',undefined,''), supported(['zh','en','fr','ar','es','ru']));
});

for (const [lang, route] of Object.entries(routes)) {
  test(route + ' 只预载当前版本，且包含菜单、引用和离线备份', () => {
    const root = '_site/data/locales' + route;
    const load = name => JSON.parse(readFileSync(root + name + '.json','utf8'));
    const html = readFileSync('_site' + route + 'index.html','utf8');
    const frame = JSON.parse(html.match(/id="firstFrame" type="application\/json">(.+?)<\/script>/)[1]);
    assert.deepEqual(Object.keys(frame), [lang]);
    const paths = [...html.matchAll(/as="fetch" href="([^"]+)"/g)].map(m=>m[1]);
    assert.deepEqual(paths,['hero','content'].map(name=>'/data/locales'+route+name+'.json'));
    const content = load('content');
    assert.deepEqual(Object.keys(content.STRINGS),[lang]);
    assert.deepEqual(Object.keys(load('hero').HERO).filter(k=>k in routes),[lang]);
    assert.ok(Object.keys(routes).every(k=>content.LANG_META[k]));
    assert.ok(content.STRINGS[lang].biography && load('places').cities);
    assert.ok(content.ESSAYS.every(item => item.title[lang] && (item.url || item.body[lang])));
    assert.ok(load('works').length > 0);
    for (const story of content.FIELD_STORIES) {
      assert.deepEqual(Object.keys(story.title), [lang]);
      for (const side of story.sides) {
        for (const ref of side.links || []) if (ref.id) assert.ok(content.CITATIONS[ref.id], ref.id);
      }
    }
  });
}
