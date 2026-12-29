---
type: regex
target:
  source: file
  path: docs/specs/link-checker-reports-the-links-that-need-a-look.ledger.json
pattern: '(?=[\s\S]*"story":\s*5,(?:(?!"story":)[\s\S])*names each link whose target doesn''t exist, with its file)(?=[\s\S]*"story":\s*6,(?:(?!"story":)[\s\S])*reports a link as suspect once its parent changes after its last review)(?=[\s\S]*"story":\s*9,(?:(?!"story":)[\s\S])*reports a requirement holding too many links, with their number)'
---
