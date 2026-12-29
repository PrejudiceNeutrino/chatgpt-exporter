import { afterEach, describe, expect, it } from "vitest";
import {
  actionRow,
  capturePointedAnswer,
  extractDocument,
  extractSelection,
  messageElements,
  messageRole,
  pointedAnswer,
} from "../src/extract";
import { responsePairs, selectTurns } from "../src/presets";
import type { Turn } from "../src/model";

// Synthetic markup only. Row labels, toolbar dimensions and nested clipping
// reproduce layout classes that have previously broken response targeting.
const controls =
  '<button aria-label="Copy response">Copy</button><button aria-label="Good response">Like</button>';
const footer = '<div class="footer">' + controls + "</div>";
const clip =
  '<div class="clip" style="height:30px;width:150px;overflow:hidden">' +
  footer +
  "</div>";
const root = (html: string) =>
  new DOMParser().parseFromString("<main>" + html + "</main>", "text/html");
const marked = (role: string, body: string, id?: string) =>
  '<div data-message-author-role="' +
  role +
  '"' +
  (id ? ' data-message-id="' + id + '"' : "") +
  ">" +
  body +
  "</div>";
const pair = (prompt: string, answer: string) =>
  marked("user", prompt) + marked("assistant", answer);
function text(turn: Turn) {
  return turn.blocks
    .map((b) => {
      if (b.type === "code") return b.text;
      if ("children" in b)
        return b.children
          .map((n) => (n.type === "text" ? n.text : ""))
          .join("");
      return "";
    })
    .join(" ");
}
function pairs(doc: Document) {
  return responsePairs(extractDocument(doc)).map(({ prompts, response }) => [
    prompts.map(text),
    text(response),
  ]);
}
function oneWithFooter(doc: Document, expected: string) {
  const answers = messageElements(doc).filter(
    (n) => messageRole(n) === "assistant",
  );
  expect(answers).toHaveLength(1);
  const anchor = actionRow(answers[0]);
  expect(
    anchor === doc.querySelector(".footer") ||
      anchor?.contains(doc.querySelector(".footer")),
  ).toBe(true);
  expect(text(extractDocument(doc).turns.at(-1)!)).toBe(expected);
  return answers[0];
}

afterEach(() => {
  window.getSelection()?.removeAllRanges();
  document.body.replaceChildren();
});

describe("ChatGPT response layout regression fixtures", () => {
  it("retains only innermost explicit messages inside nested role and prose markers", () => {
    const doc = root(
      '<article data-turn="user"><div class="user-message-bubble">Question</div></article><article data-turn="assistant">' +
        marked(
          "assistant",
          '<div class="markdown"><div class="prose"><p>Solution</p></div></div>',
          "a1",
        ) +
        "</article>",
    );
    expect(pairs(doc)).toEqual([[["Question"], "Solution"]]);
    expect(extractDocument(doc).turns[1].id).toBe("a1");
  });
  it("pairs each test-id question with its own answer through conversation-turn wrappers", () => {
    const doc = root(
      ["A", "B"]
        .map(
          (id) =>
            '<section data-testid="conversation-turn-' +
            id +
            '"><div data-testid="user-message">Q' +
            id +
            '</div><section data-testid="assistant-message">A' +
            id +
            "</section></section>",
        )
        .join(""),
    );
    expect(pairs(doc)).toEqual([
      [["QA"], "AA"],
      [["QB"], "AB"],
    ]);
  });
  it("recognizes short data-role markers without requiring paragraph elements", () => {
    const doc = root(
      '<span data-role="user">Units?</span><div data-role="assistant">Meters</div>',
    );
    expect(pairs(doc)).toEqual([[["Units?"], "Meters"]]);
  });
  it("uses editable-bubble controls to infer a prompt before an anonymous footer answer", () => {
    const doc = root(
      '<article><div class="whitespace-pre-wrap">Compute</div><div><button aria-label="Copy"></button><button data-testid="edit-message"></button></div></article><article><div><p>Computed</p></div>' +
        footer +
        "</article>",
    );
    expect(pairs(doc)).toEqual([[["Compute"], "Computed"]]);
    oneWithFooter(doc, "Computed");
  });
  it("infers a right-aligned multiline prompt without mistaking a code block for a prompt", () => {
    const doc = root(
      '<section class="justify-end"><div class="whitespace-pre-wrap">First\nSecond</div></section><section class="markdown"><pre><code class="whitespace-pre-wrap">sum()</code></pre></section>',
    );
    expect(pairs(doc)).toEqual([[["First\nSecond"], "sum()"]]);
  });
  it("deduplicates nested unmarked prose and ignores unrelated application panels", () => {
    const doc = root(
      '<aside><div class="markdown">Sidebar</div></aside><nav><div class="prose">Menu</div></nav><div role="dialog"><div class="markdown">Modal</div></div><form><div data-message-content>Input</div></form><div class="prose"><div class="markdown"><p>Answer</p></div></div>',
    );
    expect(pairs(doc)).toEqual([[[], "Answer"]]);
  });
  it("accepts standalone data-message-content after a known user turn", () => {
    const doc = root(
      "<div data-user-message>Velocity?</div><div data-message-content><h2>Magnitude</h2><p>42</p></div>",
    );
    expect(pairs(doc)).toEqual([[["Velocity?"], "Magnitude 42"]]);
  });
  it("maps a clipped action strip to the prose preceding its narrow wrapper", () => {
    const doc = root(
      '<article><div class="answer"><p>Calculation</p><p>Conclusion</p></div>' +
        clip +
        "</article>",
    );
    expect(oneWithFooter(doc, "Calculation Conclusion")).toBe(
      doc.querySelector(".answer"),
    );
  });
  it("recovers a flat answer with headings and sibling paragraphs above native actions", () => {
    const doc = root(
      "<article><h3>Finding</h3><p>One</p><p>Two</p>" + footer + "</article>",
    );
    expect(oneWithFooter(doc, "Finding One Two")).toBe(
      doc.querySelector("article"),
    );
  });
  it("resolves four accessible-role icon actions even with no English labels", () => {
    const doc = root(
      '<article><section><p>Result</p></section><div class="footer">' +
        '<span role="button"><svg></svg></span>'.repeat(4) +
        "</div></article>",
    );
    oneWithFooter(doc, "Result");
  });
  it("associates a turn-action list item in an ordered conversation with its own preceding prose", () => {
    const doc = root(
      '<ol><li role="listitem"><div><p>First</p></div>' +
        footer +
        '</li><li role="listitem"><div><p>Second</p></div>' +
        footer +
        "</li></ol>",
    );
    expect(pairs(doc)).toEqual([
      [[], "First"],
      [[], "Second"],
    ]);
    expect(messageElements(doc).map(actionRow)).toEqual(
      Array.from(doc.querySelectorAll(".footer")),
    );
  });
  it("uses a combined anonymous question/answer wrapper without including the prompt in answer-only mode", () => {
    const doc = root(
      '<article><section><div class="user-message-bubble">Question</div><div><p>Solution</p></div></section>' +
        footer +
        "</article>",
    );
    expect(pairs(doc)).toEqual([[["Question"], "Solution"]]);
    const capture = extractDocument(doc);
    expect(
      selectTurns(capture, [capture.turns[1].id], false).map(text),
    ).toEqual(["Solution"]);
  });
  it("pairs speaker headings even when a prompt contains multiple marked spans and the answer has no footer yet", () => {
    const doc = root(
      '<div><div style="display:contents"><h4 class="sr-only"><span>You said:</span><span hidden>Time</span></h4>' +
        '<div class="items-end"><div class="whitespace-pre-wrap"><span class="whitespace-pre-wrap">Find</span> area</div></div></div>' +
        '<div aria-hidden="true"><h4 class="sr-only">ChatGPT said:</h4><div><p>Discarded</p></div></div>' +
        "<div><button>Worked for 10s</button></div>" +
        '<div><h4 class="sr-only"><span>ChatGPT said:</span><span hidden>Time</span></h4>' +
        '<div class="reply"><div class="markdown"><p>Result</p></div><div><p>Units</p></div></div></div></div>',
    );
    expect(pairs(doc)).toEqual([[["Find area"], "Result Units"]]);
    expect(messageElements(doc)[1]).toBe(doc.querySelector(".reply"));
  });
  it("skips progress and hidden spacers between an inferred prompt and the answer", () => {
    const doc = root(
      '<div><div><div class="items-end"><div class="whitespace-pre-wrap">Question</div></div>' +
        '<div aria-hidden="true"></div><div><button>Progress</button></div>' +
        '<div aria-hidden="true"><p>Collapsed</p></div><div class="answer"><p>Final</p></div>' +
        '<div hidden><p>Alternative</p></div></div><span aria-hidden="true"></span>' +
        footer +
        "</div>",
    );
    expect(oneWithFooter(doc, "Final")).toBe(doc.querySelector(".answer"));
    expect(pairs(doc)).toEqual([[["Question"], "Final"]]);
  });
  it("does not create extra replies from headings inside code, explicit messages or the composer", () => {
    const named = '<h4 class="sr-only">ChatGPT said:</h4><div>Text</div>';
    const doc = root(
      "<pre>" +
        named +
        "</pre><form>" +
        named +
        "</form>" +
        marked("assistant", named),
    );
    expect(messageElements(doc)).toEqual([
      doc.querySelector("[data-message-author-role]"),
    ]);
  });
  it("ignores copy actions in a code preview and in an answer list", () => {
    const doc = root(
      '<article><div class="answer"><pre><code>value</code>' +
        footer +
        "</pre><ol><li><p>Example</p>" +
        footer +
        "</li></ol><p>End</p></div>" +
        footer +
        "</article>",
    );
    const answers = messageElements(doc);
    expect(answers).toEqual([doc.querySelector(".answer")]);
    expect(actionRow(answers[0])).toBe(doc.querySelector("article > .footer"));
  });
  it("ignores image actions before the first paragraph when matching the final response footer", () => {
    const doc = root(
      '<article><div class="answer"><div><button aria-label="Copy image">Copy</button><button>Save</button></div><p>Plot</p><p>Interpretation</p></div>' +
        clip +
        "</article>",
    );
    oneWithFooter(doc, "Plot Interpretation");
  });
  it("prefers the final action strip to media controls between paragraphs in a marked answer", () => {
    const doc = root(
      marked(
        "assistant",
        '<p>Overview</p><div class="media-actions"><button aria-label="Copy image">Copy</button><button>Save</button></div><p>Conclusion</p>' +
          footer,
      ),
    );
    oneWithFooter(doc, "Overview Conclusion");
  });
  it("keeps neighboring paragraphs when a rich block fails", () => {
    const doc = root(
      marked(
        "assistant",
        "<p>Before</p><figure>Chart label</figure><p>After</p>",
      ),
    );
    const roots = messageElements(doc);
    const figure = doc.querySelector("figure")!;
    const matches = figure.matches.bind(figure);
    figure.matches = (selector) => {
      figure.matches = matches;
      throw new Error("Broken widget " + selector);
    };
    const [reply] = extractDocument(doc, roots).turns;
    expect(text(reply)).toBe("Before Chart label After");
    expect(reply.warnings.join(" ")).toContain("text fallback");
  });
  it("retains an unmarked response when an editor loads before its feedback row", () => {
    const doc = root(
      '<div><p>Start</p><div id="widget"></div><p>End</p></div><div class="footer"><button aria-label="Copy"></button><button aria-label="Feedback"></button><button aria-label="Read aloud"></button></div>',
    );
    const before = messageElements(doc);
    expect(before).toHaveLength(1);
    doc.querySelector("#widget")!.innerHTML =
      '<textarea></textarea><div class="cm-content" contenteditable="true"></div>';
    expect(messageElements(doc)[0]).toBe(before[0]);
    expect(text(extractDocument(doc).turns[0])).toContain("End");
  });
  it("does not infer an answer from composer and navigation controls", () => {
    const doc = root(
      "<aside><p>Clip</p>" +
        footer +
        "</aside><section><p>Draft</p><div><textarea></textarea>" +
        controls +
        "</div></section><form><p>Draft</p>" +
        footer +
        "</form>",
    );
    expect(messageElements(doc)).toHaveLength(0);
  });
  it("keeps regenerated answer branches and extension controls out of the current response", () => {
    const doc = root(
      "<div hidden>" +
        pair("Old", "Discarded") +
        '</div><div inert><div class="markdown">Draft</div></div><div aria-hidden="true">' +
        marked("assistant", "Prior") +
        "</div>" +
        pair(
          "Current",
          '<div data-exporter-ignore><div class="markdown">Export settings</div>' +
            controls +
            "</div><p>Retained</p>",
        ),
    );
    expect(pairs(doc)).toEqual([[["Current"], "Retained"]]);
  });
  it("does not reintroduce an aria-hidden answer via its otherwise valid anonymous action row", () => {
    const doc = root(
      '<article aria-hidden="true"><div><p>Hidden alternative</p></div>' +
        footer +
        "</article>" +
        pair("Prompt", "Visible answer"),
    );
    expect(pairs(doc)).toEqual([[["Prompt"], "Visible answer"]]);
  });
  it("updates action row association after native controls rerender without duplicating exporter rows", () => {
    const doc = root(marked("assistant", "<p>Body</p>" + footer));
    const [first] = messageElements(doc);
    const old = actionRow(first)!;
    old.outerHTML = "<div data-exporter-ignore>" + controls + "</div>" + clip;
    expect(messageElements(doc)).toEqual([first]);
    expect(actionRow(first)).not.toBe(old);
    expect(text(extractDocument(doc).turns[0])).toBe("Body");
  });
  it("safely falls back to manually pointed text in a proseless article", () => {
    const doc = root(
      '<article><div><span id="target">Selected</span></div></article><article><span>Unrelated</span></article>',
    );
    expect(messageElements(doc)).toEqual([]);
    const answer = pointedAnswer(doc.querySelector("#target")!);
    expect(answer).toBe(doc.querySelector("article"));
    const turn = capturePointedAnswer(answer!);
    expect(text(turn)).toBe("Selected");
    expect(turn.warnings.join()).toMatch(/Manually selected/);
    expect(pointedAnswer(doc.querySelector("main")!)).toBeUndefined();
  });
  it("restricts an unrecognized layout to the user's highlighted fragment", () => {
    document.body.innerHTML =
      "<main><div><span>Before </span><b>Chosen</b><span> after</span></div></main>";
    const selection = window.getSelection()!;
    selection.selectAllChildren(document.querySelector("b")!);
    const turn = extractSelection(selection)!;
    expect(text(turn)).toBe("Chosen");
    expect(turn.warnings.join()).toMatch(/plain text/);
  });
  it("deduplicates identical platform message IDs and preserves document order on subset selection", () => {
    const doc = root(
      marked("assistant", "A", "same") +
        marked("assistant", "B", "same") +
        marked("assistant", "C", "same-1"),
    );
    const capture = extractDocument(doc);
    const ids = capture.turns.map((turn) => turn.id);
    expect(new Set(ids).size).toBe(3);
    expect(
      selectTurns(capture, [ids[2], ids[0], ids[0]], false).map(text),
    ).toEqual(["A", "C"]);
  });
  it("defers unrelated equations and media while capturing the clicked answer and all matching prompts", () => {
    const long = "A".repeat(150);
    const doc = root(
      pair(
        "Old prompt",
        "<button>Copy</button>" + long + "<p>$$x^2$$</p><iframe></iframe>",
      ) +
        marked("user", "Follow-up") +
        marked("user", "<b>Precision</b>") +
        marked("assistant", "<p>$$y^2$$</p>") +
        pair("Next prompt", "<h3>Future</h3><pre><code>redraw()</code></pre>"),
    );
    const roots = messageElements(doc);
    const partial = extractDocument(doc, roots, roots[4]);
    const full = extractDocument(doc, roots);
    expect(partial.turns.map((t) => t.id)).toEqual(full.turns.map((t) => t.id));
    expect(partial.turns.slice(2, 5)).toEqual(full.turns.slice(2, 5));
    expect(partial.turns[4].blocks[0]).toMatchObject({
      type: "math",
      tex: "y^2",
    });
    expect(partial.turns[1].warnings).toEqual([]);
    expect(partial.turns[1].blocks).toEqual([
      {
        type: "paragraph",
        children: [{ type: "text", text: long.slice(0, 101) }],
      },
    ]);
    expect(partial.turns[6].blocks).toHaveLength(1);
    expect(full.turns[6].blocks[1].type).toBe("code");
    expect(full.turns[1].warnings.length).toBeGreaterThan(0);
    expect(responsePairs(partial)[1].prompts.map(text)).toEqual([
      "Follow-up",
      "Precision",
    ]);
  });
  it("does not attach a stale prompt to an adjacent assistant-only continuation", () => {
    const doc = root(
      pair("Question", "First answer") +
        marked("assistant", "Continuation") +
        marked("user", "Pending"),
    );
    expect(pairs(doc)).toEqual([
      [["Question"], "First answer"],
      [[], "Continuation"],
    ]);
    const capture = extractDocument(doc);
    expect(selectTurns(capture, [capture.turns[2].id], true).map(text)).toEqual(
      ["Continuation"],
    );
  });
});
