import os, re, subprocess, collections, json
files=subprocess.check_output(["git","ls-files","-z"]).decode().split("\0")
files=[p for p in files if p]
source=[p for p in files if p.startswith(("src/","server/","public/","scripts/","supabase/",".github/")) and p.endswith((".ts",".tsx",".js",".mjs",".sql",".yml",".yaml",".css"))]
patterns={
 "html_dinamico":r"dangerouslySetInnerHTML|\.innerHTML\s*=",
 "execucao_dinamica":r"\beval\s*\(|\bnew Function\s*\(",
 "postmessage":r"\bpostMessage\s*\(|addEventListener\(\s*['\"]message",
 "typescript_escape":r"@ts-nocheck|@ts-ignore|@ts-expect-error|\bas any\b",
 "pendencias":r"\b(?:TODO|FIXME|HACK)\b",
 "sql_definer":r"\bSECURITY\s+DEFINER\b",
 "sql_rls":r"\b(?:ENABLE|DISABLE)\s+ROW LEVEL SECURITY\b",
 "sql_allow_all":r"\b(?:USING|WITH CHECK)\s*\(\s*true\s*\)",
 "workflow_unpinned":r"^\s*(?:-\s*)?uses:\s*[^@\s]+@(?![a-f0-9]{40}\b)\S+",
 "workflow_write_all":r"permissions:\s*write-all",
 "hardcoded_secret_candidate":r"(?i)(?:api[_-]?key|password|secret|service[_-]?role[_-]?key)\s*[:=]\s*['\"][A-Za-z0-9_./+=-]{20,}['\"]",
 "insecure_tls":r"rejectUnauthorized\s*:\s*false|NODE_TLS_REJECT_UNAUTHORIZED\s*=\s*['\"]0"
}
hits=collections.defaultdict(list); sizes=[]; scanned=0
for p in source:
 try: s=open(p,encoding="utf-8").read()
 except (UnicodeError,OSError): continue
 scanned+=1
 lines=s.splitlines(); sizes.append((len(lines),p))
 if p.endswith((".test.ts",".test.tsx")): continue
 for i,line in enumerate(lines,1):
  for n,pat in patterns.items():
   if re.search(pat,line,re.I if n.startswith("sql") else 0): hits[n].append(f"{p}:{i}")
print("AUDIT_SCOPE",json.dumps({"tracked":len(files),"source_scanned":scanned,"ext":dict(collections.Counter(p.rsplit(".",1)[-1] for p in source)),"largest":sorted(sizes,reverse=True)[:15]}))
for n in patterns: print("AUDIT_PATTERN",n,json.dumps({"count":len(hits[n]),"locations":hits[n][:45]}))
