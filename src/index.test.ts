import { describe, expect, it } from "vitest";
import {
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
} from "./index";

const config = {
  apiUrl: "https://api.openalex.org",
  search: "Health Informatics",
  limit: 25,
};

const subfield = {
  id: "https://openalex.org/subfields/2718",
  display_name: "Health Informatics",
  description: "discipline at the intersection of information science, computer science, and health care",
  display_name_alternatives: ["Medical Informatics", "Clinical Informatics"],
  domain: { id: "https://openalex.org/domains/4", display_name: "Health Sciences" },
  field: { id: "https://openalex.org/fields/27", display_name: "Medicine" },
  topics: [{ id: "https://openalex.org/T271800", display_name: "Artificial Intelligence in Healthcare and Education" }],
  siblings: [{ id: "https://openalex.org/subfields/2717", display_name: "Public Health, Environmental and Occupational Health" }],
  ids: { openalex: "https://openalex.org/subfields/2718", wikipedia: "https://en.wikipedia.org/wiki/Health_informatics" },
  works_api_url: "https://api.openalex.org/works?filter=primary_topic.subfield.id:2718",
  works_count: 131491,
  cited_by_count: 878875,
  created_date: "2024-01-23T15:19:48",
  updated_date: "2026-05-30T03:03:46",
};

describe("OpenAlex subfield helpers", () => {
  it("builds ids", () => {
    expect(subfieldId(subfield)).toBe("https://openalex.org/subfields/2718");
    expect(shortSubfieldId(subfield.id)).toBe("2718");
    expect(subfieldSubjectId(subfield.id)).toBe("openalex.subfield:https%3A%2F%2Fopenalex.org%2Fsubfields%2F2718");
    expect(parseSubfieldSubjectId("openalex.subfield:https%3A%2F%2Fopenalex.org%2Fsubfields%2F2718")).toBe(subfield.id);
    expect(parseSubfieldSubjectId("2718")).toBe("2718");
  });

  it("maps subfields to subjects", () => {
    const subject = subjectFromSubfield(config, subfield, "2026-05-30T08:00:00Z");
    expect(subject.id).toBe("openalex.subfield:https%3A%2F%2Fopenalex.org%2Fsubfields%2F2718");
    expect(subject.kind).toBe("openalex.subfield");
    expect(subject.title).toBe("Health Informatics");
    expect(subject.status).toBe("done");
    expect(subject.native_status).toBe("medicine");
    expect(subject.assignee).toBe("Medicine");
    expect(subject.url).toBe("https://openalex.org/subfields/2718");
    expect(subject.priority).toBe(1);
    expect(subject.custom?.short_id).toBe("2718");
    expect(subject.custom?.topics).toEqual(subfield.topics);
    expect(subject.custom?.works_api_url).toBe(subfield.works_api_url);
  });

  it("extracts subfield fields", () => {
    expect(titleFromSubfield(subfield)).toBe("Health Informatics");
    expect(descriptionFromSubfield(subfield)).toBe(
      "Health Sciences > Medicine | discipline at the intersection of information science, computer science, and health care | works:131491 | citations:878875",
    );
    expect(nativeStatus(subfield)).toBe("medicine");
    expect(nativeStatus({ ...subfield, field: { display_name: "Computer Science" } })).toBe("computer-science");
    expect(statusFromSubfield({})).toBe("ready");
    expect(priorityFromSubfield({ ...subfield, cited_by_count: 120000 })).toBe(2);
    expect(priorityFromSubfield({ ...subfield, cited_by_count: 10 })).toBe(3);
    expect(priorityFromSubfield({ ...subfield, works_count: 0, cited_by_count: 0 })).toBe(4);
  });

  it("labels and filters subfields", () => {
    expect(labelsFromSubfield(config, subfield)).toEqual([
      "openalex",
      "subfield",
      "medicine",
      "search:health-informatics",
      "domain:health-sciences",
      "field:medicine",
      "topic:artificial-intelligence-in-healthcare-and-education",
    ]);
    expect(matchesConfiguredFilters({ ...config, localQuery: "clinical informatics" }, subfield)).toBe(true);
    expect(matchesConfiguredFilters({ ...config, localQuery: "T271800" }, subfield)).toBe(true);
    expect(matchesConfiguredFilters({ ...config, localQuery: "does-not-match" }, subfield)).toBe(false);
    expect(matchesFilters(config, subfield, { labels_all: ["openalex", "field:medicine"] })).toBe(true);
  });

  it("normalizes timestamps and limits", () => {
    expect(toIso("2024-01-23T15:27:11")).toBe("2024-01-23T15:27:11.000Z");
    expect(toIso(undefined)).toBeUndefined();
    expect(listLimit({ limit: 5 }, 25)).toBe(5);
    expect(listLimit({ limit: 200 }, 25)).toBe(25);
  });
});
