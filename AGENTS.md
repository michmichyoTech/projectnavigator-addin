# Instructions

This project starts from behavior specifications written in French and or in English, without code.

## General working mode
- Always begin from the vision.
- Then, if the backlog `spec/backlog.md` and the functional behavior described in `spec/current-step.md` exist, address the step. If these do not exist, run prompt 01. 
- If behavior is ambiguous, ask for assumptions explicitly instead of inventing hidden rules.
- Prefer a small, incremental implementation plan over large rewrites.
- Minimize regression risk.
- Never expand the scope of a step.
- Modify **only the files required** for the current step.
- After each step, clearly state:
    - what has been done,
    - how it was validated,
    - whether you are moving to the next step or waiting for the user.
- Always propose manual verification steps.
- Prefer explicit acceptance criteria.
- If tests are suggested, keep them focused on the current behavior only.

## Architecture rules
- Keep business logic separate from UI logic.
- Prefer pure functions for parsing, normalization, dependency graph building, and traversal.
- Each new iteration should add only one function or one tightly scoped behavior.
- Do not rewrite unrelated files.
- Do not rename files or exported functions unless explicitly requested.
- Keep the repository **consistent and testable at all times**.

## File design rules
- One file should have one primary responsibility.
- One function should correspond to one clear step of the behavior.
- Keep functions small and testable.
- Avoid DOM access except in UI-specific files.

## Output expectations
When asked to propose implementation:
1. Restate the requested behavior.
2. Propose the smallest safe decomposition into files and functions.
3. For each function, define:
   - purpose
   - inputs
   - outputs
   - edge cases
4. Provide a verification plan for the current step.
5. Do not jump to later steps unless asked.

## Verification rules
1. If the step is **purely technical and verifiable without human intervention**:
   - define the test plan,
   - run the tests,
   - if a test fails, fix the issue and run the tests again,
   - validate the step only once **all tests pass**,
   - record everything in `docs/validation-log.md` and specifiy that validation has been automatic,
   - then automatically move to the next step.
2. If the step **requires visual or functional verification by the user**:
   - implement the step,
   - prepare a **clear and concrete user test protocol**,
   - specify exactly what to run, what actions to perform, which data to use, and the expected result,
   - set `docs/current-step.md` status to `WAITING_FOR_USER_VALIDATION`,
   - record the state in `docs/validation-log.md`,
   - stop and wait for **explicit user validation**,
   - never move to the next step without explicit feedback.

## Progression rules
- After a step is validated, 
   - change the `docs/current-step.md` status to "Validated",
   - record the state in `docs/validation-log.md`,
   - check the corresponding item in the backlog checklist
   - Git commit, and if the Git is not initiated, initiate it
   - switch to the next unchecked item of the backlog.
- Before any code modification, update `docs/current-step.md` with:
   - the step identifier,
   - its objective,
   - its scope and out of scope,
   - the validation type - manual or automatic,
   - the validation plan and acceptance criteria,
   - the status, initiated as "To be implemented".
- The next step must preserve previous behavior.
- Prefer additive changes over refactors.

## Language
- Respond in French unless code comments must be in English.