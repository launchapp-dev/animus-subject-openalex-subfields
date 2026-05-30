import { definePlugin, PluginKind, type Subject, type SubjectBackend, type SubjectListParams, type SubjectStatus } from "@launchapp-dev/animus-plugin-sdk";

const NAME = "animus-subject-openalex-subfields";
const VERSION = "0.1.0";
const SUBJECT_KIND = "openalex.subfield";
const DEFAULT_API_URL = "https://api.openalex.org";
const DEFAULT_SEARCH = "Health Informatics";

interface Config {
  apiUrl: string;
  search: string;
  filter?: string;
  sort?: string;
  mailto?: string;
  localQuery?: string;
  limit: number;
}

interface OpenAlexSubfieldNode {
  id?: string;
  display_name?: string;
}

interface OpenAlexSubfield {
  id?: string;
  display_name?: string;
  description?: string;
  display_name_alternatives?: string[];
  domain?: OpenAlexSubfieldNode;
  field?: OpenAlexSubfieldNode;
  topics?: OpenAlexSubfieldNode[];
  siblings?: OpenAlexSubfieldNode[];
  ids?: Record<string, string | undefined>;
  works_api_url?: string;
  works_count?: number;
  cited_by_count?: number;
  updated_date?: string;
  created_date?: string;
}

interface OpenAlexListResponse {
  meta?: { count?: number; per_page?: number; page?: number; next_cursor?: string };
  results?: OpenAlexSubfield[];
}

function optionalEnv(name: string): string | undefined {
  const raw = process.env[name]?.trim();
  return raw === "" ? undefined : raw;
}

function normalizeBaseUrl(raw: string | undefined, fallback: string): string {
  return (raw ?? fallback).replace(/\/+$/, "");
}

function readPositiveInt(raw: string | undefined, fallback: number, max: number): number {
  if (!raw) return fallback;
  const value = Number.parseInt(raw, 10);
  if (!Number.isFinite(value) || value < 1) return fallback;
  return Math.min(value, max);
}

function readConfig(): Config {
  return {
    apiUrl: normalizeBaseUrl(optionalEnv("OPENALEX_API_URL"), DEFAULT_API_URL),
    search: optionalEnv("OPENALEX_SUBFIELD_SEARCH") ?? optionalEnv("OPENALEX_SEARCH") ?? DEFAULT_SEARCH,
    filter: optionalEnv("OPENALEX_SUBFIELD_FILTER") ?? optionalEnv("OPENALEX_FILTER"),
    sort: optionalEnv("OPENALEX_SUBFIELD_SORT") ?? optionalEnv("OPENALEX_SORT"),
    mailto: optionalEnv("OPENALEX_MAILTO"),
    localQuery: optionalEnv("OPENALEX_SUBFIELD_LOCAL_QUERY") ?? optionalEnv("OPENALEX_LOCAL_QUERY"),
    limit: readPositiveInt(optionalEnv("OPENALEX_SUBFIELD_LIMIT") ?? optionalEnv("OPENALEX_LIMIT"), 25, 100),
  };
}

function encodePart(value: string): string {
  return encodeURIComponent(value);
}

function decodePart(value: string): string {
  return decodeURIComponent(value);
}

function normalizeLabelValue(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "unknown";
}

function subfieldId(subfield: OpenAlexSubfield): string {
  return subfield.id ?? "";
}

function shortSubfieldId(id: string): string {
  return id.replace(/^https?:\/\/openalex\.org\/subfields\//, "");
}

function subfieldSubjectId(id: string): string {
  return `${SUBJECT_KIND}:${encodePart(id)}`;
}

function parseSubfieldSubjectId(id: string): string {
  const raw = id.startsWith(`${SUBJECT_KIND}:`) ? id.slice(`${SUBJECT_KIND}:`.length) : id;
  const value = decodePart(raw).trim();
  if (!value) throw new Error(`expected id '${SUBJECT_KIND}:<openalex-subfield-id>', got '${id}'`);
  return value;
}

function toIso(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  const normalized = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(value) ? `${value}Z` : value;
  const millis = Date.parse(normalized);
  return Number.isFinite(millis) ? new Date(millis).toISOString() : undefined;
}

function titleFromSubfield(subfield: OpenAlexSubfield): string {
  return subfield.display_name || shortSubfieldId(subfieldId(subfield));
}

function nativeStatus(subfield: OpenAlexSubfield): string {
  return subfield.field?.display_name ? normalizeLabelValue(subfield.field.display_name) : "subfield";
}

function statusFromSubfield(subfield: OpenAlexSubfield): SubjectStatus {
  return subfieldId(subfield) && titleFromSubfield(subfield) ? "done" : "ready";
}

function priorityFromSubfield(subfield: OpenAlexSubfield): number {
  const cited = subfield.cited_by_count ?? 0;
  if (cited >= 500000) return 1;
  if (cited >= 100000) return 2;
  if ((subfield.works_count ?? 0) > 0) return 3;
  return 4;
}

function labelsFromSubfield(config: Config, subfield: OpenAlexSubfield): string[] {
  const labels = new Set<string>(["openalex", "subfield", nativeStatus(subfield)]);
  if (config.search) labels.add(`search:${normalizeLabelValue(config.search)}`);
  if (subfield.domain?.display_name) labels.add(`domain:${normalizeLabelValue(subfield.domain.display_name)}`);
  if (subfield.field?.display_name) labels.add(`field:${normalizeLabelValue(subfield.field.display_name)}`);
  for (const topic of subfield.topics?.slice(0, 4) ?? []) {
    if (topic.display_name) labels.add(`topic:${normalizeLabelValue(topic.display_name)}`);
  }
  return [...labels];
}

function descriptionFromSubfield(subfield: OpenAlexSubfield): string {
  const hierarchy = [subfield.domain?.display_name, subfield.field?.display_name].filter(Boolean).join(" > ");
  const stats = [`works:${subfield.works_count ?? 0}`, `citations:${subfield.cited_by_count ?? 0}`];
  return [hierarchy, subfield.description, ...stats].filter(Boolean).join(" | ");
}

function subjectFromSubfield(config: Config, subfield: OpenAlexSubfield, fetchedAt = new Date().toISOString()): Subject {
  const id = subfieldId(subfield);
  return {
    id: subfieldSubjectId(id),
    kind: SUBJECT_KIND,
    title: titleFromSubfield(subfield),
    description: descriptionFromSubfield(subfield),
    status: statusFromSubfield(subfield),
    created_at: toIso(subfield.created_date) ?? fetchedAt,
    updated_at: toIso(subfield.updated_date) ?? fetchedAt,
    labels: labelsFromSubfield(config, subfield),
    assignee: subfield.field?.display_name || subfield.domain?.display_name,
    url: id || undefined,
    native_status: nativeStatus(subfield),
    priority: priorityFromSubfield(subfield),
    custom: {
      openalex_id: id,
      short_id: shortSubfieldId(id),
      description: subfield.description,
      display_name_alternatives: subfield.display_name_alternatives,
      domain: subfield.domain,
      field: subfield.field,
      topics: subfield.topics,
      siblings: subfield.siblings,
      ids: subfield.ids,
      works_api_url: subfield.works_api_url,
      works_count: subfield.works_count,
      cited_by_count: subfield.cited_by_count,
      raw: subfield,
    },
  };
}

function matchesConfiguredFilters(config: Config, subfield: OpenAlexSubfield): boolean {
  if (!config.localQuery) return true;
  const needle = config.localQuery.toLowerCase();
  const haystack = [
    subfield.id,
    subfield.display_name,
    subfield.description,
    subfield.display_name_alternatives?.join(" "),
    subfield.domain?.id,
    subfield.domain?.display_name,
    subfield.field?.id,
    subfield.field?.display_name,
    subfield.topics?.map((topic) => [topic.id, topic.display_name].filter(Boolean).join(" ")).join(" "),
    subfield.siblings?.map((sibling) => [sibling.id, sibling.display_name].filter(Boolean).join(" ")).join(" "),
  ].join(" ").toLowerCase();
  return haystack.includes(needle);
}

function matchesFilters(config: Config, subfield: OpenAlexSubfield, params: SubjectListParams): boolean {
  if (!subfieldId(subfield) || !matchesConfiguredFilters(config, subfield)) return false;
  const subject = subjectFromSubfield(config, subfield);
  if (params.status && params.status.length > 0 && !params.status.includes(subject.status)) return false;
  if (params.assignee && params.assignee.length > 0 && (!subject.assignee || !params.assignee.includes(subject.assignee))) return false;
  const labels = new Set(subject.labels ?? []);
  if (params.labels_all && !params.labels_all.every((label) => labels.has(label))) return false;
  if (params.labels_any && params.labels_any.length > 0 && !params.labels_any.some((label) => labels.has(label))) return false;
  if (params.updated_since && new Date(subject.updated_at) < new Date(params.updated_since)) return false;
  return true;
}

function listLimit(params: SubjectListParams, fallback: number): number {
  const value = params.limit;
  if (value === undefined || !Number.isFinite(value) || value < 1) return fallback;
  return Math.min(Math.trunc(value), fallback);
}

class OpenAlexSubfieldsClient {
  constructor(private readonly config: Config) {}

  async requestJson<T>(path: string, query: Record<string, string | number | undefined> = {}): Promise<T> {
    const url = new URL(`${this.config.apiUrl}${path}`);
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined) url.searchParams.set(key, String(value));
    }
    if (this.config.mailto) url.searchParams.set("mailto", this.config.mailto);
    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": `${NAME}/${VERSION} (https://github.com/launchapp-dev/${NAME}; mailto:opensource@launchapp.dev)`,
      },
    });
    const text = await response.text();
    if (!response.ok) throw new Error(`OpenAlex API ${response.status} ${response.statusText}: ${text.slice(0, 500)}`);
    return JSON.parse(text) as T;
  }

  async list(limit = this.config.limit): Promise<OpenAlexSubfield[]> {
    const payload = await this.requestJson<OpenAlexListResponse>("/subfields", {
      search: this.config.search,
      filter: this.config.filter,
      sort: this.config.sort,
      per_page: limit,
    });
    return payload.results ?? [];
  }

  async get(id: string): Promise<OpenAlexSubfield> {
    return this.requestJson<OpenAlexSubfield>(`/subfields/${encodePart(shortSubfieldId(id))}`);
  }
}

function buildBackend(): SubjectBackend {
  let cached: { client: OpenAlexSubfieldsClient; config: Config } | null = null;
  const runtime = (): { client: OpenAlexSubfieldsClient; config: Config } => {
    if (!cached) {
      const config = readConfig();
      cached = { client: new OpenAlexSubfieldsClient(config), config };
    }
    return cached;
  };
  return {
    async list(params) {
      const { client, config } = runtime();
      const records = await client.list(listLimit(params, config.limit));
      return {
        subjects: records.filter((record) => matchesFilters(config, record, params)).map((record) => subjectFromSubfield(config, record)),
        next_cursor: null,
        fetched_at: new Date().toISOString(),
      };
    },
    async get(params) {
      const { client, config } = runtime();
      return subjectFromSubfield(config, await client.get(parseSubfieldSubjectId(params.id)));
    },
    schema() {
      return {
        kinds: [SUBJECT_KIND],
        status_values: ["ready", "in-progress", "blocked", "done", "cancelled"],
        supports_watch: false,
        supports_create: false,
        supports_pagination: false,
        native_status_values: ["subfield", "medicine", "computer-science", "health-professions", "social-sciences"],
        status_dispatch_hints: [{ native_status: "medicine", status: "done" }],
        custom_fields: [
          "openalex_id",
          "short_id",
          "description",
          "display_name_alternatives",
          "domain",
          "field",
          "topics",
          "siblings",
          "ids",
          "works_api_url",
          "works_count",
          "cited_by_count",
          "raw",
        ],
      };
    },
    async health() {
      try {
        const { client } = runtime();
        await client.list(1);
        return { status: "healthy", uptime_ms: null, memory_usage_bytes: null, last_error: null };
      } catch (err) {
        return { status: "unhealthy", uptime_ms: null, memory_usage_bytes: null, last_error: String(err) };
      }
    },
  };
}

export {
  OpenAlexSubfieldsClient,
  descriptionFromSubfield,
  labelsFromSubfield,
  listLimit,
  matchesConfiguredFilters,
  matchesFilters,
  nativeStatus,
  parseSubfieldSubjectId,
  priorityFromSubfield,
  shortSubfieldId,
  statusFromSubfield,
  subjectFromSubfield,
  titleFromSubfield,
  toIso,
  subfieldId,
  subfieldSubjectId,
};

const plugin = definePlugin({
  kind: PluginKind.SubjectBackend,
  name: NAME,
  version: VERSION,
  description: "OpenAlex subfields subject backend plugin for Animus",
  subject_kinds: [SUBJECT_KIND],
  env_required: [
    { name: "OPENALEX_SUBFIELD_SEARCH", description: `Optional OpenAlex subfield search query. Defaults to ${DEFAULT_SEARCH}.`, required: false },
    { name: "OPENALEX_API_URL", description: `Optional OpenAlex API base URL. Defaults to ${DEFAULT_API_URL}.`, required: false },
    { name: "OPENALEX_SUBFIELD_FILTER", description: "Optional OpenAlex subfields filter expression.", required: false },
    { name: "OPENALEX_SUBFIELD_SORT", description: "Optional OpenAlex subfields sort expression.", required: false },
    { name: "OPENALEX_SUBFIELD_LOCAL_QUERY", description: "Optional local text query applied to subfields after fetch.", required: false },
    { name: "OPENALEX_SUBFIELD_LIMIT", description: "Optional maximum subfield count from 1 to 100. Defaults to 25.", required: false },
    { name: "OPENALEX_MAILTO", description: "Optional contact email sent to OpenAlex polite pool.", required: false },
  ],
  impl: buildBackend(),
});

function isDirectRun(): boolean {
  const entry = process.argv[1] ?? "";
  return entry.endsWith("index.cjs") || entry.endsWith("index.js") || entry.endsWith(NAME);
}

if (isDirectRun()) {
  plugin.run().catch((err) => {
    process.stderr.write(`[${NAME}] fatal: ${String(err)}\n`);
    process.exit(1);
  });
}
