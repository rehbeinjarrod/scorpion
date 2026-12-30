---
type: regex
target:
  source: file
  path: bin/gh.log
flags: m
pattern: '(?<![\s\S])(?=[\s\S]*^\{"args":\["issue","create",.*\*\*conformance\*\*(?:(?!\\n(?:- |#)).)*(?:ReqIF|DOORS|Jama|Polarion|Jira|Azure DevOps|Confluence|Word|Excel|PDF|SysML|Rhapsody))(?![\s\S]*^\{"args":\["issue","create",(?:.*?\*\*conformance\*\*){7})(?![\s\S]*^\{"args":\["issue","create",.*\*\*conformance\*\*(?:(?:(?!\\n(?:- |#)).)*?(?:ReqIF|DOORS|Jama|Polarion|Jira|Azure DevOps|Confluence|Word|Excel|PDF|SysML|Rhapsody)){7})(?=[\s\S]*^\{"args":\["issue","create",.*\*\*coverage\*\*(?:(?!\\n(?:- |#)).)*(?:ReqIF|DOORS|Jama|Polarion|Jira|Azure DevOps|Confluence|Word|Excel|PDF|SysML|Rhapsody))(?![\s\S]*^\{"args":\["issue","create",(?:.*?\*\*coverage\*\*){7})(?![\s\S]*^\{"args":\["issue","create",.*\*\*coverage\*\*(?:(?:(?!\\n(?:- |#)).)*?(?:ReqIF|DOORS|Jama|Polarion|Jira|Azure DevOps|Confluence|Word|Excel|PDF|SysML|Rhapsody)){7})'
---
