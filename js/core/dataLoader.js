// =========================================
// dataLoader.js : data 폴더의 JSON 파일을 불러온다.
// =========================================

// 불러올 파일 목록. 새 데이터 파일이 생기면 여기에 추가한다.
const DATA_FILES = {
  config: 'data/config.json',
  players: 'data/players.json',
  cards: 'data/cards.json'
};

/**
 * JSON 파일 하나를 불러온다. 실패하면 어떤 파일이 문제인지 알려 주는 오류를 던진다.
 * @param {string} path
 */
async function loadJson(path) {
  let response;
  try {
    response = await fetch(path, { cache: 'no-cache' });
  } catch (error) {
    throw new Error(`${path} 파일을 불러오지 못했습니다. (네트워크 오류: ${error.message})`);
  }
  if (!response.ok) {
    throw new Error(`${path} 파일을 불러오지 못했습니다. (HTTP ${response.status})`);
  }
  try {
    return await response.json();
  } catch (error) {
    throw new Error(`${path} 파일의 JSON 형식이 잘못되었습니다. (${error.message})`);
  }
}

/**
 * 게임에 필요한 데이터를 모두 불러오고, id로 빨리 찾을 수 있게 정리한다.
 * @returns {Promise<object>} { config, players, cards, playersById, cardsById }
 */
export async function loadGameData() {
  const names = Object.keys(DATA_FILES);
  const results = await Promise.all(names.map((name) => loadJson(DATA_FILES[name])));
  const data = {};
  names.forEach((name, index) => {
    data[name] = results[index];
  });

  data.playersById = indexBy(data.players, 'playerId');
  data.cardsById = indexBy(data.cards, 'cardId');

  // 카드가 없는 선수를 가리키면 바로 알 수 있게 검사
  for (const card of data.cards) {
    if (!data.playersById[card.playerId]) {
      throw new Error(`cards.json의 ${card.cardId}가 없는 선수(${card.playerId})를 가리킵니다.`);
    }
  }
  return data;
}

function indexBy(list, key) {
  const map = {};
  for (const item of list) map[item[key]] = item;
  return map;
}
