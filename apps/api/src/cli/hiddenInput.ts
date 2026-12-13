import { stdin, stdout } from 'node:process';
import { StringDecoder } from 'node:string_decoder';
export function hiddenInput(prompt: string): Promise<string> {
  if (!stdin.isTTY || !stdout.isTTY)
    return Promise.reject(new Error('Потрібен інтерактивний захищений термінал.'));
  stdout.write(prompt);
  return new Promise((resolve, reject) => {
    let value = '';
    const decoder = new StringDecoder('utf8');
    const raw = stdin.isRaw;
    const finish = (error?: Error) => {
      stdin.off('data', onData);
      stdin.setRawMode(raw);
      stdin.pause();
      stdout.write('\n');
      if (error) reject(error);
      else resolve(value);
    };
    const onData = (chunk: Buffer) => {
      for (const ch of decoder.write(chunk)) {
        if (ch === '\u0003' || ch === '\u0004') {
          finish(new Error('Скасовано.'));
          return;
        }
        if (ch === '\r' || ch === '\n') {
          finish();
          return;
        }
        if (ch === '\u007f' || ch === '\b') {
          value = Array.from(value).slice(0, -1).join('');
          continue;
        }
        // Відхиляємо керуючі послідовності, а не змінюємо пароль непомітно.
        if (ch < ' ' || ch === '\u001b') {
          finish(new Error('Недопустима керуюча клавіша.'));
          return;
        }
        value += ch;
        if (Buffer.byteLength(value) > 72) {
          finish(new Error('Пароль перевищує 72 байти.'));
          return;
        }
      }
    };
    stdin.setRawMode(true);
    stdin.on('data', onData);
    stdin.resume();
  });
}
