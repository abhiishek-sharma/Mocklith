---
title: In depth
level: advanced
---

## Shared libraries for many pipelines
When many repositories copy the same Jenkinsfile, one change means editing all of them. A shared library is a Git repository with common pipeline code. A file such as `vars/deployApp.groovy` with a `call` method becomes a step named `deployApp` that any pipeline can use. Load the library with a fixed version, so a new release does not change every build at once. Security depends on where it is set up. A global trusted library runs outside the Groovy sandbox with full rights on the controller, so anyone who can push to it has, in effect, admin rights. Review it like production code, and keep it small enough that a team can still see what its pipeline does.

```groovy
// vars/deployApp.groovy in the shared library
def call(Map config) {
    if (!config.environment) {
        error 'deployApp needs an environment'
    }
    sh "./deploy.sh ${config.environment}"
}

// Jenkinsfile in an application repository
// @Library('team-pipelines@2.4.0') _
// deployApp(environment: 'staging')
```

### Key points

- Its code runs outside the Groovy sandbox with full rights on the controller.

### Questions

Question: Why must write access to a global trusted shared library be limited to a few people?
Answer: Its code runs outside the Groovy sandbox with full rights on the controller. Anyone who can push to it could read credentials or change Jenkins, so write access is close to admin access.

## Why pipelines survive a restart
Jenkins saves the state of a running pipeline to disk, so a build can continue after the controller restarts. To do this, the Groovy code runs in a special style that can pause at each step, and it runs on the controller, even inside an `agent` block. Only steps such as `sh` do their work on the agent. Two problems follow. A variable that cannot be saved to disk, such as a regular expression matcher, can fail with `NotSerializableException`. Large loops or file parsing in Groovy also load the controller. Mark small helper methods with `@NonCPS` when they need such objects, but do not call pipeline steps inside them. Better still, move heavy work into a script.

```groovy
@NonCPS
String findVersion(String text) {
    def match = text =~ /version=(\S+)/
    return match ? match[0][1] : null
}

node('linux') {
    def text = sh(script: 'cat build.properties', returnStdout: true)
    echo "Version: ${findVersion(text)}"
}
```

### Key points

- Pipeline Groovy runs on the controller, even when the stage has an agent.

### Questions

Question: A pipeline parses a huge log file with Groovy code inside an agent block, and the whole Jenkins server becomes slow. Why?
Answer: Pipeline Groovy runs on the controller, even when the stage has an agent. Only steps such as sh run on the agent, so do the parsing in a shell command or a small program there.

## Keeping the controller safe and replaceable
The controller holds credentials and can reach your systems, so treat it as a critical server. Set its own executors to zero, turn on access control, and do not let pull requests from strangers change the pipeline that runs with your secrets. Plugins bring most of the features and also many of the security fixes you must install, so keep few and update them often, on a test copy first. Store the settings as files with the Configuration as Code plugin, and pin the plugin list, so you can build a new controller from scratch. Back up `JENKINS_HOME`, including the keys in its `secrets` folder. Without them the saved credentials cannot be decrypted. Test the restore.

```yaml
jenkins:
  systemMessage: "Managed from code. Do not change settings here."
  numExecutors: 0
  mode: EXCLUSIVE
unclassified:
  location:
    url: "https://jenkins.example.com/"
```

### Key points

- The encryption keys in the secrets folder of JENKINS_HOME were missing.

### Questions

Question: You restored credentials.xml on a new controller, but none of the credentials work. What was missing from the backup?
Answer: The encryption keys in the secrets folder of JENKINS_HOME were missing. The credentials are stored encrypted, so they are useless without the keys, and a restore test would have shown it.
