import { createHash } from "node:crypto";
import { PrismaService } from "../src/prisma/prisma.service";
import { FullWorkflowService } from "../src/full-workflow/full-workflow.service";
import { PricingService } from "../src/orders/pricing.service";

describe("FullWorkflowService delivery completion", () => {
  it("clears the used OTP hash and returns the customer's delivery charge", async () => {
    const otp = "123456";
    const deliveryHash = createHash("sha256").update(otp).digest("hex");
    const tx = {
      delivery: { update: jest.fn().mockResolvedValue({}) },
      order: {
        update: jest.fn().mockResolvedValue({
          id: "order-1",
          status: "DELIVERED",
          deliveryPaise: 3000,
        }),
      },
    };
    const prisma = {
      userRole: {
        findUnique: jest.fn().mockResolvedValue({ status: "ACTIVE" }),
      },
      rider: { findUnique: jest.fn().mockResolvedValue({ id: "rider-1" }) },
      delivery: {
        findFirst: jest.fn().mockResolvedValue({
          id: "delivery-1",
          status: "PICKED_UP",
          deliveryOtpHash: deliveryHash,
        }),
      },
      $transaction: jest.fn((callback) => callback(tx)),
    } as unknown as PrismaService;
    const service = new FullWorkflowService(prisma, new PricingService());

    const result = await service.markDelivered("user-1", "order-1", { otp });

    expect(tx.delivery.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "DELIVERED",
          deliveryOtpHash: null,
        }),
      }),
    );
    expect(result).toMatchObject({ status: "DELIVERED", deliveryPaise: 3000 });
  });
});
