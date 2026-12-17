"use strict";

const assert = require("node:assert/strict");
const { existsSync, readdirSync, statSync } = require("node:fs");
const { join } = require("node:path");
const { chromium } = require("playwright");
const { courses, discoverLessons } = require("./lesson-sources.cjs");
const { prepareLesson } = require("./verify_lessons.cjs");

const [baseUrl, siteDirectory, revision] = process.argv.slice(2);
if (!baseUrl || !siteDirectory) throw Error("Usage: node verify_site.cjs <site-url> <site-directory> [revision]");
const site = new URL(baseUrl);
const lessons = discoverLessons({ includeTextDrafts: true });

function verifyLocalFile(target, from) {
    assert.ok(target.pathname.startsWith(site.pathname), "Link points outside the Pages base URL: " + target);
    const local = decodeURIComponent(target.pathname.slice(site.pathname.length));
    const filename = join(siteDirectory, local.endsWith("/") || !local ? local + "index.html" : local);
    assert.ok(statSync(filename, { throwIfNoEntry: false })?.isFile(), `Missing ${target} linked from ${from}`);
}

async function visit(page, url) {
    const response = await page.goto(url.href, { waitUntil: "domcontentloaded" });
    assert.ok(response?.ok(), "Could not open " + url);
    if (revision) {
        assert.equal(await page.locator('meta[name="site-revision"]').getAttribute("content"), revision, url.href);
    }

    const ids = await page.locator("[id]").evaluateAll(nodes => nodes.map(node => node.id));
    assert.equal(new Set(ids).size, ids.length, "Duplicate element ID on " + url);
    const preview = url.pathname.includes("/withdrafts/");
    assert.equal(await page.locator('meta[name="robots"][content*="noindex"]').count(), preview ? 1 : 0, url.href);
    const references = await page.locator("a[href], link[href], script[src]").evaluateAll(nodes => nodes.map(node => node.href || node.src));
    for (const reference of new Set(references)) {
        const target = new URL(reference);
        if (!preview) assert.doesNotMatch(target.pathname, /\/withdrafts(?:\/|$)/, `Draft link on ${url}`);
        if (target.origin !== site.origin) continue;
        verifyLocalFile(target, url);
        if (target.pathname === url.pathname && target.hash) {
            assert.ok(ids.includes(decodeURIComponent(target.hash.slice(1))), `Missing anchor ${target}`);
        }
    }
}

async function questionBank(page) {
    return JSON.parse(await page.locator("#question-bank").textContent());
}

async function verifyLesson(page, lesson, quiz, bank) {
    const url = new URL(lesson.route, site);
    await visit(page, url);
    assert.deepEqual(await questionBank(page), bank, `Unexpected question bank on ${url}`);
    const badge = page.locator(".eyebrow .draft-badge");
    assert.equal(await badge.count(), lesson.draft ? 1 : 0, url.href);
    if (lesson.draft) assert.equal(await badge.textContent(), "Черновик");
    const quizLink = new URL(quiz);
    quizLink.searchParams.set("through", lesson.number);
    const links = await page.locator("a[href]").evaluateAll(anchors => anchors.map(anchor => anchor.href));
    assert.ok(links.includes(new URL("../#course-lessons", quiz).href), `Missing lesson list link on ${url}`);
    if (bank.some(question => question.lesson_number === lesson.number)) {
        assert.ok(links.includes(quizLink.href), `Missing current-course quiz link on ${url}`);
    }
    if (lesson.draft) {
        assert.ok(!links.includes(quizLink.href.replace("/withdrafts/", "/")), `Public quiz link for draft on ${url}`);
        if (!lesson.framework) return;
    }

    const sourceBlock = id => page.locator(`pre#${id}, #${id} pre`);
    const normalize = source => source.replace(/\r\n/g, "\n").trimEnd();
    assert.equal(normalize(await sourceBlock("practice-program").textContent()), normalize(lesson.practice), `${url}: practice code`);
    for (const example of lesson.examples) {
        assert.equal(normalize(await sourceBlock(`snippet-${example.id}`).textContent()), normalize(example.code), `${url}: #snippet-${example.id}`);
        assert.equal(normalize(await sourceBlock(`output-${example.id}`).textContent()), normalize(example.output), `${url}: #output-${example.id}`);
    }

    const selfCheck = page.locator('.content > section[aria-labelledby="lesson-self-check"]');
    assert.equal(await selfCheck.count(), 1, `${url}: expected a separate self-check section`);
    assert.equal(await selfCheck.locator("h2#lesson-self-check").textContent(), "Проверь себя после задания");
    const selfCheckAfterPractice = await selfCheck.evaluate(section =>
        Boolean(document.getElementById("practice-program").compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING));
    assert.ok(selfCheckAfterPractice, `${url}: the self-check must follow the practice`);

    const frame = page.locator("#course-compiler");
    if (!lesson.browserRuntime) {
        assert.equal(await frame.count(), 0, `${url}: local-only lesson must not load a browser compiler`);
        return;
    }
    assert.equal(await frame.getAttribute("data-course"), lesson.course.id, url.href);
    assert.equal(await frame.getAttribute("data-lesson"), String(lesson.number), url.href);
    const compilerSource = await frame.getAttribute("data-src") ?? await frame.getAttribute("src");
    assert.ok(compilerSource, `Missing compiler URL on ${url}`);
    const compilerUrl = new URL(compilerSource, url);
    assert.equal(compilerUrl.origin, site.origin, `Compiler must share its origin with ${url}`);
    assert.match(compilerUrl.pathname.slice(site.pathname.length),
        new RegExp(`^browser-compiler-net${lesson.browserRuntime}-[0-9a-f]{16}/$`),
        `Wrong compiler version path on ${url}`);
    if (revision) assert.equal(compilerUrl.searchParams.get("v"), revision, url.href);
    verifyLocalFile(compilerUrl, url);

    const task = lesson.taskId;
    assert.equal(await page.locator(`#solution-${task}`).count(), 1, `Missing starter for ${task}`);
    assert.equal(await page.locator("#lesson-completion-status").count(), 1, `Missing lesson status for ${task}`);
    assert.equal(await page.locator("#page-editor-run, #page-editor-output, #page-editor-fullscreen, #page-editor-dotnet-lab").count(), 0,
        `${task}: the lesson must leave editor controls in the compiler frame`);
    for (const selector of ["#page-editor-copy", "#page-editor-download", "#page-editor-export-feedback"]) {
        const control = page.locator(selector);
        assert.equal(await control.count(), 1, `Missing ${selector} for ${task}`);
        assert.ok(await control.evaluate(element => {
            const workspace = document.getElementById("lesson-editor-workspace");
            return !workspace.contains(element) && Boolean(workspace.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING);
        }), `${task}: ${selector} must follow the fullscreen workspace`);
    }

    const exampleIds = await page.locator(".snippet-actions button[data-example-id]")
        .evaluateAll(buttons => buttons.map(button => button.dataset.exampleId));
    const runnable = await page.evaluate(ids => ids.map(id => {
        const block = document.querySelector(`pre#snippet-${id}, #snippet-${id} pre`);
        const adapter = window.DotnetLessonSnippets;
        return adapter?.snippetIds?.includes(id) ? adapter.makeRunnable(block.textContent, id) : block.textContent;
    }), lesson.examples.map(example => example.id));
    assert.deepEqual(runnable.map(normalize), prepareLesson(lesson).examples.map(example => normalize(example.code)),
        `${task}: browser and native example code diverged`);
    assert.deepEqual(exampleIds.sort(), lesson.examples.map(example => example.id).sort(), `${task}: runnable example buttons`);
    assert.equal(await frame.getAttribute("data-start-snippet"), lesson.startSnippet, `${task}: invalid starting example`);
}

async function verifyCourse(page, course, preview) {
    const path = `courses/${course.id}/${preview ? "withdrafts/" : ""}`;
    const courseUrl = new URL(path, site);
    const quiz = new URL("quiz/", courseUrl);
    const lessonDirectory = join(siteDirectory, path, "lessons");
    const slugs = existsSync(lessonDirectory) ? readdirSync(lessonDirectory, { withFileTypes: true })
        .filter(entry => entry.isDirectory()).map(entry => entry.name) : [];
    const courseLessons = lessons.filter(lesson => lesson.course.id === course.id && (preview || !lesson.draft))
        .sort((a, b) => a.number - b.number);
    const ownPages = courseLessons.filter(lesson => lesson.draft === preview);
    assert.deepEqual(slugs.sort(), ownPages.map(lesson => lesson.slug).sort(), `Unexpected built lessons for ${path}`);
    assert.ok(courseLessons.length, `No built lessons for ${course.id}`);
    const numbers = courseLessons.map(lesson => lesson.number);
    assert.equal(new Set(numbers).size, numbers.length, `Duplicate lesson number in ${course.id}`);

    await visit(page, courseUrl);
    const cards = await page.locator("a.lesson-card").evaluateAll(cards => cards.map(card =>
        [card.href, card.querySelector(".draft-badge")?.textContent ?? null]));
    assert.deepEqual(cards, courseLessons.map(lesson =>
        [new URL(lesson.route, site).href, lesson.draft ? "Черновик" : null]), path);
    const indexBank = await questionBank(page);

    await visit(page, quiz);
    const quizRoot = page.locator("#quiz-root");
    assert.equal(await quizRoot.getAttribute("data-course"), course.id);
    const quizNumbers = (await quizRoot.getAttribute("data-lesson-numbers")).split(",").map(Number);
    assert.deepEqual(quizNumbers.sort(), [...numbers].sort(), `Missing lessons in the quiz for ${course.id}`);
    const quizLinks = await page.locator("#quiz-lesson-links").evaluate(template =>
        [...template.content.querySelectorAll("a")].map(a => a.getAttribute("href")));
    assert.deepEqual(quizLinks.sort(), courseLessons.map(lesson => new URL(lesson.route, site).pathname).sort(), path);
    const bank = await questionBank(page);
    assert.deepEqual(bank, indexBank, path);
    const questionIds = new Set();
    for (const question of bank) {
        assert.match(question.id, /^[A-Z0-9]+(?:-[A-Z0-9]+)+$/, `Invalid question ID in ${course.id}`);
        assert.ok(!questionIds.has(question.id), `Duplicate question ${question.id} in ${course.id}`);
        questionIds.add(question.id);
        assert.ok(numbers.includes(question.lesson_number), `Unpublished lesson for question ${question.id}`);
        assert.ok(question.prompt?.trim(), `Missing prompt for question ${question.id}`);
        assert.ok(typeof question.answer === "string" && question.answer.trim(), `Missing reference answer for ${question.id}`);
    }
    const prompts = await page.locator('[id^="quiz-prompt-"]').evaluateAll(nodes => nodes.map(node => node.id));
    assert.deepEqual(prompts.sort(), bank.filter(q => q.prompt.includes("`")).map(q => "quiz-prompt-" + q.id).sort(), path);
    for (const lesson of courseLessons.filter(lesson => !lesson.draft)) {
        assert.ok(bank.some(q => q.lesson_number === lesson.number), `Missing questions for ${lesson.path}`);
    }

    for (const lesson of ownPages) await verifyLesson(page, lesson, quiz, bank);
    return bank;
}

async function verifyGuideNavigation(page) {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    const expectSection = id => page.waitForFunction(id => {
        const section = document.getElementById(id)?.closest("details");
        if (!section?.open || location.hash !== "#" + id) return false;
        const { top, bottom } = section.querySelector("summary").getBoundingClientRect();
        return top >= 0 && bottom <= innerHeight;
    }, id);

    await page.goto(new URL("about/#course-progress", site).href);
    await expectSection("course-progress");

    await page.goto(new URL("about/", site).href);
    const toc = page.locator("[data-disclosure-nav]");
    const practiceLink = toc.locator('a[href="#practice"]');
    await practiceLink.click();
    await expectSection("practice");
    await page.locator("#practice").press("Enter");
    await practiceLink.press("Enter");
    await expectSection("practice");

    await page.locator("#practice").press("Enter");
    await toc.locator('a[href="#daily-review"]').click();
    await expectSection("daily-review");
    await page.goBack();
    await expectSection("practice");
}

async function verify() {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ serviceWorkers: "block" });
        // The page contract only needs generated markup and its lesson adapter.
        await page.route("**/browser-compiler-net*/**", route => route.abort());
        await visit(page, site);
        for (const path of ["about/", "copyright/"]) await visit(page, new URL(path, site));
        for (const course of courses) {
            const published = await verifyCourse(page, course, false);
            const preview = await verifyCourse(page, course, true);
            const numbers = new Set(lessons.filter(l => l.course.id === course.id && !l.draft).map(l => l.number));
            assert.deepEqual(published, preview.filter(q => numbers.has(q.lesson_number)), course.id);
        }
        await verifyGuideNavigation(page);
        console.log("Built site: checked internal links, guide navigation, quiz banks and the contract for every lesson");
    } finally {
        await browser.close();
    }
}

verify().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
