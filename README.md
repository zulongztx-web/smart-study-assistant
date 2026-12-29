# Smart Study Assistant

**Turn course materials into a structured path for preview, review, and mastery.**

Smart Study Assistant is an open-source, local-first study workbench that helps students learn faster before, during, and after class. Upload lecture slides, textbook chapters, PDFs, or notes, and the app organizes them into chapters, key points, practice questions, mock exams, and a wrong-question notebook — so revision becomes a clear loop instead of rereading everything from scratch.

> 智能学习助手：帮助学生快速进行课程预习、复习与学习巩固。上传课件、教材或笔记，即可生成章节结构、重点提炼、练习题、模拟考试与错题本，形成完整的学习闭环。

## Why this project?

Students often have plenty of material but no efficient way to turn it into understanding. Smart Study Assistant focuses on three moments:

1. **Preview （预习）** — see the chapter structure and core concepts before class.
2. **Review （复习）** — extract key points, formulas, and likely exam focuses from dense materials.
3. **Consolidate （巩固）** — practice with generated questions, take mock exams, and revisit mistakes until they are mastered.

## Features

- **Document import & parsing** — PDF, PPTX, Markdown, and text materials, with OCR support for scanned pages and formula-aware extraction.
- **Chapter & outline generation** — automatically structures long documents into navigable chapters.
- **Key-point extraction** — highlights core concepts, definitions, and formulas, with source evidence so students can trace every point back to the original material.
- **Practice & quizzes** — generates questions from your own course materials, with AI-assisted grading and explanations.
- **Mock exams** — assembles timed exam papers weighted by chapter importance, with a detailed score report.
- **Wrong-question notebook** — collects mistakes for targeted re-practice until mastered.
- **AI tutor drawer** — ask follow-up questions in context while studying.
- **Bring your own AI provider** — connect mainstream LLM providers with your own API key, or explore the built-in demo documents without a key.
- **Local-first** — documents and study data are stored in the browser; nothing is uploaded to a project server.
- **Engineering-friendly** — built with dense technical courses in mind: formula rendering (KaTeX), discipline glossaries, a curve-fitting workbench, and interactive simulators.

## Quick start

```bash
git clone https://github.com/zulongztx-web/smart-study-assistant.git
cd smart-study-assistant
npm install
npm run dev
```

Then open the local URL printed by Vite (default `http://localhost:5173`).

### Other scripts

```bash
npm run build            # production build
npm run build:portable   # single-file portable build
npm test                 # run the test suite (Vitest)
npm run lint             # lint with oxlint
```

## Tech stack

- React 19 + Vite
- Tailwind CSS 4
- KaTeX for formula rendering
- PDF.js and Tesseract.js for document parsing and OCR
- IndexedDB / local storage for local-first data

## Project structure

```text
src/
  components/   UI: workbench, exam, wrong-book, tutor, modals
  services/     AI providers, file parsing, PDF OCR
  store/        app state and local database
  prompts/      prompt templates for tutoring, exams, grading
  data/         demo materials, glossaries, provider configs
  utils/        text cleaning, chunking, question synthesis, tests
```

## Roadmap

- More disciplines and course templates
- Spaced-repetition scheduling for the wrong-question notebook
- Import/export of study packs to share between classmates
- English UI localization

## Contributing

Issues and pull requests are welcome. If you are a student using this for a real course, feedback about what helped (or didn't) is especially valuable. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Privacy

Your documents, API keys, and study records stay in your browser. When you configure an AI provider, requests go directly from your browser to that provider. Never commit API keys or personal course materials to this repository.

## License

Released under the [MIT License](LICENSE). Third-party assets bundled in the source (such as embedded font/CMap data used for offline PDF parsing) remain under their respective licenses.
