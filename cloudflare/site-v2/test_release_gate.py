import unittest
from release_gate import WORKFLOWS, REVIEWS, workflow_checks, evidence_checks, template
SHA="a"*40
def run(name,**kw):
 return dict({"workflowName":name,"headSha":SHA,"headBranch":"main","event":"push","status":"completed","conclusion":"success","createdAt":"2026-12-05T00:00:00Z","databaseId":1},**kw)
class GateTests(unittest.TestCase):
 def test_success(self):
  self.assertTrue(all(v["pass"] for v in workflow_checks([run(n) for n in WORKFLOWS],SHA).values()))
 def test_fail_closed(self):
  n=WORKFLOWS[0]
  for rows in ([],[run(n,headSha="b"*40)],[run(n,event="pull_request")],[run(n,headBranch="feature")],[run(n),run(n,status="in_progress",databaseId=2)],[run(n),run(n,conclusion="failure",databaseId=2)]):
   self.assertFalse(workflow_checks(rows,SHA)[n]["pass"])
 def test_evidence(self):
  self.assertFalse(any(evidence_checks(template(),SHA).values()))
  self.assertFalse(evidence_checks({"sha":SHA,"reviews":{"seo":{"status":"pass","reference":"TODO"}}},SHA)["seo"])
  self.assertTrue(all(evidence_checks({"sha":SHA,"reviews":{n:{"status":"pass","reference":"fixture"} for n in REVIEWS}},SHA).values()))
if __name__=="__main__":unittest.main()
