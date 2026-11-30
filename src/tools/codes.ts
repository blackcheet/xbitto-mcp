import { readFile, stat } from "node:fs/promises";
import { extname } from "node:path";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { Api } from "../api.js";
import { readCodeLines } from "../files.js";
import { code, coverField, getSavedPaywall, handle, keepSaved, paywallBody, paywallFields, query, type SavedPaywall } from "./common.js";

// Codes: access credentials (accounts among them), license keys, proxies, gift cards and the like, sold one or several to an order. Each
// consumer gets codes of their own from the item's stock, which the creator fills.

// The API takes this many codes in one request, each one line of at most this many characters. One call
// of a tool takes at most CODES_CALL_MAX, as one Add in the dashboard does; an account holds at most
// 10,000 unsold codes across all its items.
export const CODES_PER_REQUEST = 100;
export const CODE_MAX_LENGTH = 500;
export const CODES_CALL_MAX = 1000;

// Every line of this file becomes something a consumer can buy, so only a plain list is read: a .txt or
// .csv file of reasonable size, never whatever file an instruction hidden in a web page names.
const CODES_FILE_MAX_BYTES = 2 * 1024 * 1024;

async function readCodesFile(path: string): Promise<string> {
  if (![".txt", ".csv"].includes(extname(path).toLowerCase())) throw new Error("The codes file must be a .txt or .csv file.");
  const info = await stat(path).catch(() => null);
  if (!info?.isFile()) throw new Error(`Not a file: ${path}`);
  if (info.size > CODES_FILE_MAX_BYTES) throw new Error("The codes file is larger than 2 MB.");
  return readFile(path, "utf8");
}

// The codes a tool was given, as a list or as a file, read a line a code.
async function readCodes({ codes, file }: { codes?: string[]; file?: string }) {
  if ((codes === undefined) === (file === undefined)) throw new Error("Give either codes or file.");
  const lines = readCodeLines(file !== undefined ? await readCodesFile(file) : codes!.join("\n"), CODE_MAX_LENGTH);
  if (lines.codes.length === 0) throw new Error(`No codes to add: every line was empty${lines.tooLong ? ` or over ${CODE_MAX_LENGTH} characters` : ""}.`);
  if (lines.codes.length > CODES_CALL_MAX) throw new Error(`At most ${CODES_CALL_MAX} codes in one call. Split the list.`);
  return lines;
}

type Added = { added: number; duplicates: number; served: number; stats: unknown };

// Sends codes to an item's stock CODES_PER_REQUEST at a time, in order. What went in before a refusal
// stays in stock; the error says how far it got.
async function sendCodes(api: Api, item: string, codes: string[], sentBefore = 0, total = codes.length) {
  const sum = { added: 0, duplicates: 0, served: 0, stats: null as unknown };
  for (let start = 0; start < codes.length; start += CODES_PER_REQUEST) {
    try {
      const answer = await api.post<Added>(`/api/codes/${item}/stock`, { codes: codes.slice(start, start + CODES_PER_REQUEST) });
      sum.added += answer.added;
      sum.duplicates += answer.duplicates;
      sum.served += answer.served;
      sum.stats = answer.stats;
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new Error(`${reason} Added ${sentBefore + sum.added} of ${total} codes to ${item} before stopping; add the rest with add_codes.`);
    }
  }
  return sum;
}

const codesInput = {
  codes: z.array(z.string()).optional().describe("The codes, one per entry. A login is one code, written on one line, e.g. user:password."),
  file: z.string().optional().describe("Path to a .txt or .csv file the user named, one code per line (at most 2 MB)."),
};

const itemFields = {
  ...paywallFields,
  coverUrl: z.string().url().optional().describe("A third-party https image URL for the cover. Xbitto stores only the address."),
  blurCover: z.boolean().optional().describe("Blur the cover on the landing page."),
  codeLabel: z.string().max(40).optional().describe('What the order page calls the codes, e.g. "License Key". Left out: "Your Code".'),
  maxPerOrder: z
    .number()
    .int()
    .min(1)
    .max(50)
    .optional()
    .describe("How many codes one order may buy (1–50). Above 1 the landing page asks how many; the price is per code. Left out: 1."),
  note: z
    .string()
    .max(2000)
    .optional()
    .describe("Instructions shown with the codes after payment, e.g. login steps. Plain text, line breaks kept. Never shown to an API key."),
};

type ItemArgs = {
  title?: string;
  description?: string;
  price?: string;
  payoutWalletIds?: string[];
  verifyPayer?: boolean;
  coverUrl?: string;
  blurCover?: boolean;
  codeLabel?: string;
  maxPerOrder?: number;
  note?: string;
};

// The item's paywall settings, as the dashboard's form sends them. An update passes the item's saved
// settings, so what it leaves out keeps its saved value.
const itemBody = (api: Api, args: ItemArgs, saved: SavedPaywall | null = null) => {
  const input = keepSaved(args, saved);
  return paywallBody(api, input, {
    coverUrl: input.coverUrl ?? null,
    coverBlur: args.blurCover ?? saved?.coverBlur ?? false,
    codeLabel: args.codeLabel ?? saved?.codeLabel ?? "",
    maxPerOrder: args.maxPerOrder ?? saved?.maxPerOrder ?? 1,
    ...(args.note === undefined ? {} : { note: args.note }),
  });
};

export function registerCodesTools(server: McpServer, api: Api) {
  server.registerTool(
    "list_codes",
    {
      title: "List Codes Items",
      description: "The account's Codes items, newest first, ten a page, each with its stock counted. Pass nextCursor back as cursor for the next page.",
      inputSchema: {
        q: z.string().max(100).optional().describe("Search the short code and title."),
        status: z.enum(["active", "disabled", "blocked"]).optional(),
        tag: z.string().optional().describe("Only items with this tag."),
        cursor: z.string().optional(),
      },
      annotations: { readOnlyHint: true },
    },
    handle((args: { q?: string; status?: string; tag?: string; cursor?: string }) => api.get(`/api/codes${query(args)}`)),
  );

  server.registerTool(
    "get_codes",
    {
      title: "Get Codes Item",
      description:
        "One Codes item: its settings, its redeem link and its stock — `left` unsold, `used` given to orders, `waiting` owed to orders " +
        "that paid while it was short (codes added next go to them first). The codes themselves and the note are never shown to an API key.",
      inputSchema: { code },
      annotations: { readOnlyHint: true },
    },
    handle(({ code }: { code: string }) => api.get(`/api/codes/${code}`)),
  );

  server.registerTool(
    "create_codes",
    {
      title: "Create Codes Item",
      description:
        "Sell codes — access credentials (including accounts such as user:password), license keys, proxies, gift cards — each consumer getting their own from the item's stock. " +
        "It is created with its codes: give `codes` or `file`, one code per line (blank lines and repeats dropped, lines over 500 characters skipped and counted), up to 1000 in one call. " +
        "Ask the user for the title, price, the codes and whether there is a redeem link before calling: a redeem link given here can never be changed, " +
        "and one left out can be added once later with add_redeem_link. Every item counts against today's link allowance even if deleted. Check with whoami that it can be made first.",
      inputSchema: {
        ...itemFields,
        ...codesInput,
        redeemUrl: z
          .string()
          .url()
          .max(2048)
          .optional()
          .describe(
            "Where the codes are used, e.g. a redeem page: the order page shows a button to it. Can't be changed once set; if left out, add_redeem_link can add it once later. Left out: none yet.",
          ),
      },
    },
    handle(async (args: ItemArgs & { codes?: string[]; file?: string; redeemUrl?: string }) => {
      const lines = await readCodes(args);
      const first = lines.codes.slice(0, CODES_PER_REQUEST);
      const body = await itemBody(api, args);
      const { code } = await api.post<{ code: string }>("/api/codes", { ...body, codes: first, ...(args.redeemUrl ? { redeemUrl: args.redeemUrl } : {}) });
      const rest = await sendCodes(api, code, lines.codes.slice(CODES_PER_REQUEST), first.length, lines.codes.length);
      return { code, added: first.length + rest.added, alreadyInStock: rest.duplicates, tooLong: lines.tooLong };
    }),
  );

  server.registerTool(
    "update_codes",
    {
      title: "Update Codes Item",
      description:
        "Change a Codes item's title, price, description, cover, label, Max per Order or note. Only the fields you pass change: a field left out keeps its " +
        "saved value (pass description \"\" or coverUrl \"\" to remove them). Leave `note` out to keep the saved one (an API key never sees it). " +
        "The redeem link is not changed here: add one left out at creation with add_redeem_link. Price changes apply to new orders only.",
      inputSchema: {
        code,
        ...itemFields,
        title: paywallFields.title.optional().describe("What the consumer sees as the title. Left out: the saved title is kept."),
        price: paywallFields.price.optional().describe("Price in USDT/USDC as a decimal string. Left out: the saved price is kept."),
        coverUrl: coverField,
      },
    },
    handle(async (args: ItemArgs & { code: string }) => {
      const saved = await getSavedPaywall(api, args.code);
      // Only a Codes item takes the label, Max per Order and note; the API refuses them on anything else
      // (invalid_input), so anything else is refused here with the tool that does change it.
      if (saved && saved.product !== "codes") {
        throw new Error(
          saved.format === "link"
            ? "This is a paid link, not a Codes item. Use set_paywall to change its title, price or description."
            : "This is a gallery, video or drama, not a Codes item. Use update_content to change its title, price or description.",
        );
      }
      return api.post(`/api/links/${args.code}/paywall`, await itemBody(api, args, saved));
    }),
  );

  server.registerTool(
    "add_codes",
    {
      title: "Add Codes",
      description:
        "Add codes to a Codes item's stock: give `codes` or `file`, one code per line, up to 1000 in one call. Blank lines and repeats are dropped, " +
        "lines over 500 characters are skipped and counted, codes already in stock are counted, not added twice. " +
        "Orders that paid while the item was short get the new codes first. An account holds up to 10,000 unsold codes across its items.",
      inputSchema: { code, ...codesInput },
    },
    handle(async (args: { code: string; codes?: string[]; file?: string }) => {
      const lines = await readCodes(args);
      const sum = await sendCodes(api, args.code, lines.codes);
      return { added: sum.added, alreadyInStock: sum.duplicates, tooLong: lines.tooLong, givenToWaitingOrders: sum.served, stock: sum.stats };
    }),
  );

  server.registerTool(
    "add_redeem_link",
    {
      title: "Add Redeem Link",
      description:
        "Add the redeem link to a Codes item that was made without one. It can be done once only: after this the link can't be changed. " +
        "It is checked like any destination, and a refused address is not stored, so the chance is still there. Ask the user for the address first.",
      inputSchema: {
        code,
        redeemUrl: z.string().url().max(2048).describe("Where the codes are used, e.g. a redeem page: the order page shows a button to it."),
      },
    },
    handle(async (args: { code: string; redeemUrl: string }) => {
      const saved = await api.post<{ redeemUrl: string }>(`/api/codes/${args.code}/redeem`, { redeemUrl: args.redeemUrl });
      return { code: args.code, redeemUrl: saved.redeemUrl };
    }),
  );
}
