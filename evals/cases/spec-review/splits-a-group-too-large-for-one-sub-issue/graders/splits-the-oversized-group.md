---
type: regex
target:
  source: file
  path: bin/gh.log
flags: m
pattern: '(?<![\s\S])(?=[\s\S]*^\{"args":\["issue","create",(?=.*\*\*conformance\*\*(?:(?!\\n(?:- |#)).)*(?:ReqIF|DOORS|Jama|Polarion|Jira|Azure DevOps|Confluence|Word|Excel|PDF|SysML|Rhapsody)).*\n[\s\S]*^\{"args":\["issue","create",(?=.*\*\*conformance\*\*(?:(?!\\n(?:- |#)).)*(?:ReqIF|DOORS|Jama|Polarion|Jira|Azure DevOps|Confluence|Word|Excel|PDF|SysML|Rhapsody)))(?![\s\S]*^\{"args":\["issue","create",(?:.*?\*\*conformance\*\*){7})'
---
