from unittest import TestCase, main
from collect_descriptions import detail, plain, URL
from prepare_descriptions import digest, normalize, substantial


class Descriptions(TestCase):
    def setUp(self):
        self.job = dict(id="123", company={"identifier":"Example"}, name="Dev", visibility="PUBLIC", active=True,
                        jobAd={"sections":{"jobDescription":{"text":"<p>Build APIs</p>"},
                                           "qualifications":{"text":"Python is required."},
                                           "companyDescription":{"text":"Boilerplate"}}})

    def test_separates_duties_from_qualifications(self):
        self.assertEqual(detail(self.job,"example","123","Dev"),"Build APIs\nPython is required.")

    def test_missing_identity_or_private(self):
        for change in ({"visibility":"INTERNAL"},{"visibility":None},{"name":"Sales"},{"id":"345"},
                       {"company":{"identifier":"Other"}},{"active":False},{"jobAd":{"sections":{}}}):
            self.assertIsNone(detail(self.job|change,"example","123","Dev"))
        self.assertIsNone(URL.fullmatch("https://jobs.smartrecruiters.com/../../other/123"))
        self.assertIsNone(URL.fullmatch("https://jobs.smartrecruiters.com.example.org/Example/123"))

    def test_cleaning(self):
        self.assertEqual(plain("<script>spam</script><p>SQL &amp; QA</p>test@example.org"),"SQL & QA\n[email]")
        self.assertEqual(normalize("Call +1 800 555 5555 or https://example.org/apply"),"Call [phone] or [link]")
        self.assertFalse(substantial("Python needed"))
        self.assertEqual(digest("Build APIs, 2024"),digest("build    APIs: 2025"))
        self.assertNotEqual(digest("Use C++"),digest("Use C#"))


if __name__=="__main__":
    main()
