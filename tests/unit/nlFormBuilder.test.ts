import { describe, expect, it } from "vitest";

import { LogicBuilder } from "../../src/formBuilder/logicBuilder.js";
import { NLFormBuilder } from "../../src/formBuilder/nlFormBuilder.js";
import { QuestionTypeMapper } from "../../src/formBuilder/questionTypeMapper.js";
import { XLSFormValidator } from "../../src/formBuilder/xlsformValidator.js";

describe("NLFormBuilder", () => {
  it("uses the first segment as title and keeps inline options in one question", () => {
    const builder = new NLFormBuilder(
      new QuestionTypeMapper(),
      new LogicBuilder(),
      new XLSFormValidator(),
    );

    const result = builder.buildFromDescription(
      "Encuesta de hogar; Nombre completo; Región (Norte, Sur); ¿Tiene hijos?",
    );

    expect(result.form.settings.form_title).toBe("Encuesta de hogar");
    expect(result.form.survey).toHaveLength(3);
    expect(result.form.survey[1]).toMatchObject({
      name: "region",
      label: "Región",
      type: "select_one region_options",
    });
    expect(result.form.choices).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ list_name: "region_options", name: "norte", label: "Norte" }),
        expect.objectContaining({ list_name: "region_options", name: "sur", label: "Sur" }),
      ]),
    );
  });
});
