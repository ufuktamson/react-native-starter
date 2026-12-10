const HEX = '0123456789abcdef';

/**
 * Random RFC 4122 version 4 identifier for request correlation (`x-request-id`).
 * Not used for anything security-sensitive, so Math.random is acceptable here.
 */
export function createRequestId(random: () => number = Math.random): string {
  let id = '';
  for (let index = 0; index < 36; index += 1) {
    if (index === 8 || index === 13 || index === 18 || index === 23) {
      id += '-';
    } else if (index === 14) {
      id += '4';
    } else {
      const nibble = Math.floor(random() * 16);
      id += HEX.charAt(index === 19 ? (nibble & 0x3) | 0x8 : nibble);
    }
  }
  return id;
}
