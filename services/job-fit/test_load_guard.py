import subprocess
import unittest
from unittest.mock import Mock, patch

import check_screen_load as guard


class GuardTest(unittest.TestCase):
    def test_low_disk_never_loads_models(self):
        with (
            patch.object(guard.shutil, "disk_usage", return_value=Mock(free=7 * guard.GIB)),
            patch.object(guard.subprocess, "Popen") as start,
            self.assertRaisesRegex(RuntimeError, "8 GiB"),
        ):
            guard.run()
        start.assert_not_called()

    @unittest.skipUnless(guard.os.name == "posix", "process groups are POSIX only")
    def test_low_disk_during_rehearsal_stops_only_the_test_group(self):
        child = Mock(pid=888)
        child.wait.side_effect = [subprocess.TimeoutExpired("worker", 1), -15]
        with (
            patch.object(guard, "check_space", side_effect=[None, RuntimeError("low")]),
            patch.object(guard.subprocess, "Popen", return_value=child) as start,
            patch.object(guard.os, "killpg") as stop,
            self.assertRaisesRegex(RuntimeError, "low"),
        ):
            guard.run()
        self.assertTrue(start.call_args.kwargs["start_new_session"])
        stop.assert_called_once_with(child.pid, guard.signal.SIGTERM)
