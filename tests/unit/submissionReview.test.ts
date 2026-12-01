import {
  buildDistribution,
  buildDuplicateGroups,
  buildGroupCounts,
  buildReviewQueue,
  buildValidationSummary,
  mergeSubmissionRecords,
} from "../../src/utils/submissionReview.js";

describe("submissionReview", () => {
  const submissions = [
    {
      _id: 1,
      nombre: "Eladio",
      region: "Norte",
      edad: 20,
      _validation_status: { label: "approved" },
    },
    {
      _id: 2,
      nombre: "Eladio",
      region: "Norte",
      edad: 17,
      _validation_status: { label: "pending" },
    },
    {
      _id: 3,
      nombre: "",
      region: "Sur",
      edad: 35,
      _validation_status: { label: "rejected" },
    },
  ] as any;

  const schema = {
    fields: [
      { name: "nombre", label: "Nombre", isRequired: true },
      { name: "region", label: "Región", isRequired: false },
      { name: "edad", label: "Edad", isRequired: false },
    ],
  } as any;

  it("calcula duplicados, distribuciones y queue de revisión", () => {
    const duplicates = buildDuplicateGroups(submissions, ["nombre", "region"]);
    const distribution = buildDistribution(submissions, "region", 10);
    const groupCounts = buildGroupCounts(submissions, ["region"]);
    const validationSummary = buildValidationSummary(submissions);
    const queue = buildReviewQueue(submissions, schema, [
      { kind: "required_fields" },
      { kind: "duplicates", matchBy: ["nombre", "region"] },
      { kind: "numeric_range", field: "edad", min: 18, max: 65 },
    ]);

    expect(duplicates).toHaveLength(1);
    expect(distribution[0]?.value).toBe("Norte");
    expect(groupCounts[0]?.count).toBe(2);
    expect(validationSummary).toHaveLength(3);
    expect(queue.length).toBeGreaterThan(0);
  });

  it("fusiona registros con fill blanks only", () => {
    const merged = mergeSubmissionRecords(
      submissions[0],
      [{ _id: 2, nombre: "Eladio", telefono: "7000-0001" }] as any,
      "fill_blanks_only",
    );

    expect(merged.telefono).toBe("7000-0001");
  });
});
