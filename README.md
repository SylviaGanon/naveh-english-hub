# Nave English Hub

Interactive English lessons and weekly tests.

## Folders

- `index.html` - home page
- `teacher.html` - test builder for the teacher: words from any weeks and topics, retest words, sentences, printed test + answer key
- `topics/` - teaching lessons (letters, vowels, new sounds)
- `quizzes/` - weekly school tests, each with a printable paper test
- `tests/` - hidden tests the teacher sends as a link (not on Nave's menu). `tests/index.html` lists them all for the teacher
- `assets/` - shared style (`nave.css`), shared engine (`nave.js`) and the list of all pages (`registry.js`)
- `templates/` - copy these to start a new page

## Add a new weekly test

1. Copy `templates/new-quiz.html` into `quizzes/` and rename it, for example `week3-cvc.html`.
2. Change the title and the word list inside it.
3. Add one line at the top of the `quizzes` list in `assets/registry.js`.

## Add a new teaching topic

1. Copy `templates/new-topic.html` into `topics/` and rename it.
2. Change the title and the word list.
3. Add one line in the `topics` list in `assets/registry.js`.

## Add a new test (hidden, sent to Nave as a link)

1. Copy `templates/new-test.html` into `tests/` and rename it, for example `week2-words.html`.
2. Change the title and the sections (drag / connect, fill the blank, change the sentence, word meaning). A test can mix topics and weeks.
3. Add one line at the top of `tests/list.js`.
4. Open `tests/index.html`, then copy the link or send it on WhatsApp. At the end of the test Nave taps a button that sends his results on WhatsApp.

Each test can be done once per device; reopening it shows the saved result. The teacher's list asks for a PIN (tiny lock at the bottom of the home page) and has "reset on this device" for testing. On a device where the PIN was entered, every test opens in teacher mode: skip parts, jump by tapping the part numbers, nothing saved or locked. A fill or change question can have `he:` (the Hebrew meaning): Nave gets a hint button that costs a quarter point.
