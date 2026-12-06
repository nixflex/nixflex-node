import type Nixflex from '../index.js';
import type { ContactListQuery } from '../types/contacts.js';

export const conversationGroups = ['contacts', 'web-agent', 'inbox'];
export const conversationFlags = Object.fromEntries(['channel', 'after', 'business-number', 'scope', 'source', 'archived', 'unread', 'before-id', 'thread', 'number']
  .map(key => [key, { type: 'string' as const }]));
export const conversationHelp = `
CAMPAIGNS AND CONVERSATIONS
  campaigns list [--status S] [--limit N]   default 50; cap 200; no cursor
  campaigns cancel <id> --confirm          in-progress work may finish
  campaigns consent <id> --body @consent.json --confirm
  campaigns resume <id> --confirm          one page only; may dial real people
  sms campaigns update <id> --body @settings.json --confirm
  sms campaigns cancel <id> --confirm
  sms campaigns consent <id> --body @consent.json --confirm
  sms campaigns resume <id> --confirm      one page only; may send real texts
  contacts preview --body @preview.json    advisory, not permission to contact
  contacts list [--channel all|voice|sms] [--business-number all|+E164] [--after CURSOR]
      --effective with +E164 includes that sender and all-number blocks. A number alone filters keyword evidence.
      --source owner|sms_optout|ai_optout|attributed|registry|support   200/page per channel bucket
  contacts add --body @numbers.json [--business-number all|+E164] [--confirm]
  contacts remove --body @number.json [--business-number all|+E164] [--confirm]
      Omit --confirm to preview. Default: All my numbers. Removal may enable scheduled outreach.
  web-agent get <number>
  web-agent update <number> --body @settings.json --confirm   string revision, full appearance
  inbox list <sms|web> <number> [--archived true|false] [--unread true|false]
       [--search TEXT] [--since ISO | --period all|today|7|30|90] [--limit N] [--offset N]
  inbox thread <sms|web> <number> --thread ID [--limit N] [--before ISO --before-id ID]
  inbox update <sms|web> <number> --thread ID --body @change.json --confirm
  inbox features
  inbox numbers [--offset N]               100/page; agents capped at 1,000
  inbox retention [--number NUMBER]
  Reads never acknowledge messages. Preserve string read_version; archive is not erasure.
  Campaign creation is executable work, NOT a draft. Writes never auto-retry.
`;

export function isConversationCommand(group: string, cmd: string, sub?: string): boolean {
  return conversationGroups.includes(group) || (group === 'campaigns' && ['list', 'cancel', 'consent', 'resume'].includes(cmd)) ||
    (group === 'sms' && cmd === 'campaigns' && ['update', 'cancel', 'consent', 'resume'].includes(sub || ''));
}
export async function runConversationCommand(c: Nixflex, pos: string[], values: Record<string, unknown>,
  body: Record<string, unknown>, confirmed: boolean): Promise<unknown> {
  const [group, cmd, a1, a2] = pos;
  const str = (key: string) => values[key] as string | undefined;
  const num = (key: string) => values[key] === undefined ? undefined : Number(values[key]);
  const bool = (key: string) => {
    if (values[key] === undefined) return undefined;
    if (values[key] !== 'true' && values[key] !== 'false') throw new Error('--' + key + ' must be true or false.');
    return values[key] === 'true';
  };
  const required = (value: string | undefined, name: string): string => {
    if (!value) throw new Error('Supply ' + name + '.');
    return value;
  };
  const write = async (action: () => Promise<unknown>) => confirmed ? action() : {
    confirmation_required: true, hint: 'No request sent. Add --confirm only for this intentional change. Never repeat an uncertain write.' };
  if (group === 'campaigns' || group === 'sms') {
    const action = group === 'sms' ? a1 : cmd;
    const resource = group === 'sms' ? c.sms.campaigns : c.campaigns;
    if (action === 'list') return c.campaigns.list({ status: str('status'), limit: num('limit') });
    const id = required(group === 'sms' ? a2 : a1, 'campaign id');
    if (action === 'cancel') return write(() => resource.cancel(id));
    if (action === 'resume') return write(() => resource.resume(id));
    if (action === 'consent') return write(() => resource.consent(id, body as never));
    if (group === 'sms' && action === 'update') return write(() => c.sms.campaigns.update(id, body as never));
  }
  if (group === 'contacts') {
    if (cmd === 'preview') return c.contacts.preview(body as never);
    if (cmd === 'list' || cmd === 'add' || cmd === 'remove') {
      const read = cmd === 'list';
      const flags = ['business-number', 'channel', 'key', 'base-url', 'json',
        ...(read ? ['after', 'scope', 'source', 'effective'] : ['body', 'set', 'yes', 'confirm'])];
      if (pos.length !== 2 || Object.keys(values).some(key => !flags.includes(key)))
        throw new Error('Unexpected contacts option. Use --business-number all or an owned +E164 number.');
      if ([values.confirm, values.yes, values.effective].some(v => v !== undefined && typeof v !== 'boolean'))
        throw new Error('Use --confirm, --yes or --effective without a value.');
      const selection = { ...body };
      if (!read && Object.keys(body).some(key => !['business_number', 'channel', cmd === 'add' ? 'phone_numbers' : 'phone_number'].includes(key)))
        throw new Error('Unexpected contact field. Use business_number for the block scope.');
      for (const key of ['channel', 'business_number']) {
        const flag = str(key.replace('_', '-'));
        if (flag === undefined) continue;
        if (key in body && body[key] !== flag) throw new Error('Conflicting ' + key + ' in body and flags.');
        selection[key] = flag;
      }
      if (selection.channel !== undefined && !['all', 'voice', 'sms'].includes(String(selection.channel)))
        throw new Error('Use channel all, voice or sms.');
      const sender = selection.business_number;
      const phone = (v: unknown) => typeof v === 'string' && /^\+[1-9]\d{6,14}$/.test(v);
      if (sender !== undefined && sender !== 'all' && !phone(sender)) throw new Error('Use all or an owned E.164 business number.');
      if (read) {
        if (str('scope') !== undefined && str('scope') !== 'effective') throw new Error('Use --scope effective or omit it.');
        const effective = values.effective || str('scope');
        if (effective && !phone(sender)) throw new Error('--effective requires one --business-number +E164.');
        return c.contacts.list({ ...selection, after: str('after'), source: str('source'),
          scope: effective ? 'effective' : undefined } as ContactListQuery);
      }
      const numbers = cmd === 'add' ? body.phone_numbers : [body.phone_number];
      if (!Array.isArray(numbers) || !numbers.length || numbers.length > 1000 || !numbers.every(phone))
        throw new Error('Supply E.164 recipients in phone_numbers for add or phone_number for remove.');
      if (!confirmed) return {
        confirmation_required: true,
        confirmation: (cmd === 'add' ? 'Block ' : 'Remove block for ') + numbers.join(', ') + ' on: ' +
          (sender === undefined || sender === 'all' ? 'All my numbers' : sender),
        channel: selection.channel ?? 'all',
        hint: (cmd === 'remove' ? 'Removal may enable scheduled outreach. ' : '') +
          'No request sent. Add --confirm only for this change. Never repeat an uncertain write.',
      };
      return cmd === 'add' ? c.contacts.add(selection as never) : c.contacts.remove(selection as never);
    }
  }
  if (group === 'web-agent') {
    const number = required(a1, 'number');
    if (cmd === 'get') return c.webAgent.get(number);
    if (cmd === 'update') return write(() => c.webAgent.update(number, body as never));
  }
  if (group === 'inbox') {
    if (cmd === 'features') return c.inbox.features();
    if (cmd === 'numbers') return c.inbox.numbers({ offset: num('offset') });
    if (cmd === 'retention') return c.inbox.retention({ number: str('number') });
    const channel = required(a1, 'channel') as 'sms' | 'web', number = required(a2, 'number');
    if (cmd === 'list') return c.inbox.list(channel, number, { archived: bool('archived'), unread: bool('unread'),
      search: str('search'), since: str('since'), period: str('period') as never, limit: num('limit'), offset: num('offset') });
    const thread = required(str('thread'), '--thread');
    if (cmd === 'thread') return c.inbox.thread(channel, number, thread, { limit: num('limit'), before: str('before'), before_id: str('before-id') });
    if (cmd === 'update') return write(() => c.inbox.update(channel, number, thread, body as never));
  }
  throw new Error('Unknown campaign or conversation command. Run nixflex --help.');
}
