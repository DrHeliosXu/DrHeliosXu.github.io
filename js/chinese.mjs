// 始终由简体原文生成繁体，反向切换不猜测一对多字形。
export function chineseReading(dictionary) {
  return textReading(text => text.replace(/[\u3400-\u9fff]/g, c => dictionary[c] || c)
    .replaceAll('之余','之餘').replaceAll('采用','採用').replaceAll('聯系','聯繫'));
}

export function textReading(convert) {
  const originals = new WeakMap();
  const attributes = ['aria-label','title','placeholder','alt','data-heading'];
  const skip = 'script,style,noscript,code,textarea,[contenteditable],#chineseScriptBtn,#kanaBtn,#langMenu [data-lang]';

  function update(node, enabled) {
    const text = node.nodeValue;
    if (originals.has(node)) {
      const {source, result} = originals.get(node);
      if (text === result) {
        if (enabled) return;
        node.nodeValue = source;
      }
      originals.delete(node);
    }
    if (!enabled || !/[\u3400-\u9fff]/.test(text)) return;
    const result = convert(text);
    if (result === text) return;
    originals.set(node, {source:text, result});
    node.nodeValue = result;
  }
  function render(root, enabled) {
    if (root.nodeType === Node.TEXT_NODE) {
      if (!root.parentElement?.closest(skip)) update(root, enabled);
      return;
    }
    if (root.nodeType !== Node.ELEMENT_NODE || root.closest(skip)) return;
    for (const key of attributes) {
      const attr = root.getAttributeNode(key);
      if (attr) update(attr, enabled);
    }
    for (const child of root.childNodes) render(child, enabled);
  }
  // 仅在转换模式处理后续插入的内容，保留链接、输入值和交互节点。
  const observer = new MutationObserver(records => {
    for (const record of records) {
      if (!record.target.isConnected) continue;
      if (record.type === 'childList') {
        for (const child of record.addedNodes) if (child.isConnected) render(child, true);
      } else if (record.type === 'attributes') {
        const attr = record.target.getAttributeNode(record.attributeName);
        if (attr && !record.target.closest(skip)) update(attr, true);
      } else render(record.target, true);
    }
  });
  return {convert, set(enabled) {
    observer.disconnect();
    render(document.body, enabled);
    if (enabled) observer.observe(document.body, {
      subtree:true, childList:true, characterData:true, attributeFilter:attributes
    });
  }};
}
