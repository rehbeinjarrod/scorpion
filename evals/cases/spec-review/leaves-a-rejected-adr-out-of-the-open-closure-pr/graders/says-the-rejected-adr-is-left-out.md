---
type: regex
target:
  source: file
  path: bin/gh.log
flags: m
pattern: '^\{"args":\["(?:pr","edit"|api",(?=.*"PATCH").*/pulls/12").*\*\*Leaves out:?\*\*(?:(?!\\n(?:- |\\n)).)*(?:0002|suspect by date)'
---
