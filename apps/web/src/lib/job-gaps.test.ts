import { describe, expect, it } from "vitest";
import { jobGaps } from "./job-gaps";

const resume = "Backend engineer. Built APIs in Spring Boot and Java. PostgreSQL every day. Negotiated contracts with two vendors.";

describe("jobGaps", () => {
  it("lists what the post names and the resume does not", () => {
    expect(jobGaps(resume, `Backend Engineer
You will maintain services in Spring Boot and work with Postgres. Our workloads run on Kubernetes and the setup is written in Terraform, so you should have worked with both. You will also run load tests in JMeter.`)).toEqual({ required: ["Kubernetes", "Terraform"], other: ["JMeter"] });
  });

  it("leaves out a skill that the resume words differently, and one the post rules out", () => {
    expect(jobGaps(resume, `Requirements:
- Contract negotiation
- PostgreSQL
You do not need Kafka.`)).toEqual({ required: [], other: [] });
  });
});
