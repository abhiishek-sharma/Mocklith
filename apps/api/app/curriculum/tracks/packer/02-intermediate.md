---
title: Going further
level: intermediate
---

## Variables and several targets
You often need the same image for more than one place, such as two regions, two clouds or a local virtual machine for tests. One build can use several sources, and Packer runs them in parallel with the same provisioners. Variables hold what differs, such as the application version, and you pass them on the command line or in a file. Mark a variable as `sensitive` so that Packer hides it in its output. Lock the plugin versions in the `required_plugins` block, otherwise the same file can behave differently next month. Do not force everything into one build. When each target needs many exceptions, separate files are easier to read.

```hcl
packer {
  required_plugins {
    amazon = {
      source  = "github.com/hashicorp/amazon"
      version = "~> 1.3"
    }
  }
}

variable "app_version" {
  type = string
}

variable "download_token" {
  type      = string
  sensitive = true
}
```

### Key points

- Without a limit, a later build can download a newer plugin and behave differently although your file did not change.

### Questions

Question: Why should you fix the versions of Packer plugins in the file?
Answer: Without a limit, a later build can download a newer plugin and behave differently although your file did not change. Fixed versions make a build today and a build next month give the same kind of image.

## Test an image before anyone uses it
A finished build only proves that the scripts ended without an error. It does not prove that a server made from the image works. Check in two steps. During the build, use a last provisioner that tests the result, for example that the web server's configuration is valid. After the build, start a real server from the image, wait for it to become healthy, run a few requests and delete it. Only then mark the image as approved, for instance with a tag. Production should use approved images only, by their exact id. If it takes "the newest image" by itself, a bad build can reach production without any decision.

```hcl
build {
  sources = ["source.amazon-ebs.web"]

  provisioner "shell" {
    inline = ["sudo nginx -t", "systemctl is-enabled nginx"]
  }

  post-processor "manifest" {
    output = "image.json"
  }
}
```

### Key points

- The build machine is not the same as a fresh server.

### Questions

Question: Your Packer build finished without errors. Why should you still start a server from the image before you use it in production?
Answer: The build machine is not the same as a fresh server. Services may fail to start at boot, or settings may still belong to the old machine, and only a real start with a health check shows that.
