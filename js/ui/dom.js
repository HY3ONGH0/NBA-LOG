// =========================================
// dom.js : 화면 요소를 만드는 작은 도우미 함수
// =========================================

/**
 * HTML 요소 하나를 만든다.
 * @param {string} tag - 태그 이름 (예: 'div', 'button')
 * @param {object} [options]
 * @param {string} [options.className] - 클래스 이름
 * @param {string} [options.text] - 안에 넣을 글자 (HTML이 아니라 글자로 들어감)
 * @param {object} [options.attrs] - 그 밖의 속성 (예: { type: 'button' })
 * @param {Array<Node|string>} [children] - 안에 넣을 자식 요소들
 * @returns {HTMLElement}
 */
export function el(tag, options = {}, children = []) {
  const node = document.createElement(tag);
  if (options.className) node.className = options.className;
  if (options.text !== undefined) node.textContent = options.text;
  if (options.attrs) {
    for (const [name, value] of Object.entries(options.attrs)) {
      if (value === false || value === null || value === undefined) continue;
      node.setAttribute(name, value === true ? '' : String(value));
    }
  }
  for (const child of children) {
    node.append(child);
  }
  return node;
}

/** 받침이 있으면 '을', 없으면 '를'을 붙인다. 예: '루키 팩' → '루키 팩을' */
export function withObjectParticle(word) {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return `${word}을(를)`;
  return word + (code % 28 ? '을' : '를');
}

/** 받침이 있으면 '이', 없으면 '가'를 붙인다. 예: '루카 돈치치' → '루카 돈치치가' */
export function withSubjectParticle(word) {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return `${word}이(가)`;
  return word + (code % 28 ? '이' : '가');
}
