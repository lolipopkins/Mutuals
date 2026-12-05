// A guess at what kind of account a username belongs to, from the username alone.
// Nothing is looked up online. It is a hint for sorting, and it can be wrong.
//
// Rule: [word, mode, exceptions]
//   in    - the word appears anywhere in a part of the username
//   edge  - a part equals the word, or starts or ends with it
//   end   - a part equals the word or ends with it
//   exact - a part equals the word
const RULES = {
  business: [
    ['official', 'in'], ['shop', 'in', /bishop|shopaholic/], ['store', 'in', /restore/], ['boutique', 'in'], ['apparel', 'in'],
    ['clothing', 'in'], ['company', 'in'], ['brand', 'edge', /brand(on|i|y|ie|o|t)|bertrand/], ['merch', 'in', /merchant$/], ['supply', 'in'],
    ['collectibles', 'in'], ['records', 'in'], ['magazine', 'in'], ['media', 'end'], ['agency', 'in'], ['marketing', 'in'],
    ['restaurant', 'in'], ['bakery', 'in'], ['coffee', 'in'], ['brewing', 'in'], ['brewery', 'in'], ['salon', 'end'], ['barber', 'in'],
    ['realty', 'in'], ['realestate', 'in'], ['fitness', 'end'], ['studios', 'in'], ['gallery', 'in'], ['publishing', 'in'],
    ['entertainment', 'in'], ['productions', 'in'], ['festival', 'in'], ['convention', 'in'], ['events', 'end'],
    ['news', 'end'], ['press', 'end', /express|impress|depress|compress|suppress|cypress/], ['toys', 'end'], ['games', 'end'], ['cafe', 'end'], ['gym', 'end'],
    ['tv', 'end'], ['hq', 'end'], ['co', 'exact'], ['llc', 'exact'], ['inc', 'exact'], ['ltd', 'exact'], ['fm', 'exact'], ['mag', 'exact'],
  ],
  fan: [
    ['fanpage', 'in'], ['fanacc', 'in'], ['fanclub', 'in'], ['fans', 'end'], ['fan', 'exact'], ['daily', 'in'], ['memes', 'in'], ['meme', 'edge'],
    ['edits', 'end', /credits$/], ['clips', 'end'], ['quotes', 'in'], ['facts', 'end', /artifacts$/], ['aesthetic', 'in'], ['archive', 'in'],
    ['updates', 'in'], ['community', 'in'], ['central', 'end'], ['nation', 'end', /imagination|donation|carnation|destination|explanation/],
    ['lovers', 'end'], ['addicts', 'end'], ['posts', 'end'], ['page', 'end', /rampage$/], ['club', 'end'], ['source', 'end'],
  ],
  creator: [
    ['illustration', 'in'], ['illustrator', 'in'], ['illustrates', 'in'], ['photography', 'in'], ['photographer', 'in'], ['tattoo', 'in'],
    ['artist', 'in'], ['artwork', 'in'], ['drawing', 'in'], ['draws', 'end'], ['sketch', 'in'], ['paints', 'end'], ['painting', 'in'],
    ['design', 'in'], ['studio', 'in'], ['cosplay', 'in'], ['makeup', 'in'], ['comics', 'in'], ['animation', 'in'], ['animator', 'in'],
    ['sculpt', 'in'], ['creates', 'end'], ['creations', 'in'], ['creative', 'in'], ['crafts', 'end'], ['handmade', 'in'], ['podcast', 'in'],
    ['gaming', 'in'], ['plays', 'end', /displays$/], ['vlogs', 'in'], ['writes', 'end'], ['author', 'edge'], ['films', 'end'], ['film', 'edge'],
    ['photos', 'end'], ['photo', 'edge'], ['music', 'edge'], ['beats', 'end'], ['band', 'end', /husband$|headband$|armband$/],
    ['arts', 'end', /(hearts|parts|carts|darts|charts|starts|smarts|warts)$/], ['art', 'edge', /(heart|smart|start|stewart|stuart|mozart|bart|cart|dart|chart|kart|hart|apart|depart|mart|wart|quart)$|^part$|^art(hur|ur|em|ic|if)|^art(ie|y)$/],
    ['ink', 'edge', /(th|p|l|dr|w|s|bl|k|m|r|st|br|shr|o|cl|sl|f|z)ink$/],
    ['fx', 'end'], ['sfx', 'end'], ['vfx', 'end'], ['mua', 'end'], ['dev', 'end'], ['dj', 'exact'], ['yt', 'exact'], ['ttv', 'end'],
  ],
};
const ORDER = ['business', 'fan', 'creator'];

function hit(part, [word, mode, except]) {
  if (except && except.test(part)) return false;
  if (part === word) return true;
  if (mode === 'exact') return false;
  if (mode === 'in') return part.includes(word);
  // A short word glued onto another word needs room, so "art" matches "horrorart" but not "bart".
  const room = word.length > 4 || part.length >= word.length + 2;
  if (mode === 'end') return room && part.endsWith(word);
  return room && (part.endsWith(word) || part.startsWith(word));
}

// Returns { type: 'business' | 'fan' | 'creator', word } or null when the username gives no hint.
export function guessType(username) {
  const parts = String(username).toLowerCase().replace(/[0-9]+/g, '.').split(/[._]+/).filter(Boolean);
  for (const type of ORDER) {
    for (const rule of RULES[type]) {
      for (const part of parts) if (hit(part, rule)) return { type, word: rule[0] };
    }
  }
  return null;
}
