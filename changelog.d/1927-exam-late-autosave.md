### Fixed

#### A submitted exam stays submitted when an earlier autosave fails afterwards

When an answer autosave was still on its way while the student submitted, and the server rejected that save after accepting the submission, the exam screen replaced the submitted state with a conflict message or a late-submission note. A save that fails once the attempt is closed is now ignored.
