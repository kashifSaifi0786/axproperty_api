const { calculateMonthlyIncentive } = require("./controllers/incentive"); // Update path
const Incentive = require("./model/incentive"); // Mocked Mongoose model
const { monthlyIncentiveSlab } = require("./utils/incentiveSlabs"); // Import updated slab

jest.mock("./model/incentive", () => ({
  find: jest.fn(() => ({
    limit: jest.fn().mockReturnThis(),
    sort: jest.fn().mockResolvedValue([]), // Ensure valid response
  })),
}));

describe("calculateMonthlyIncentive", () => {
  beforeEach(() => {
    jest.clearAllMocks(); // Clear mocks before each test
  });

  test("should return 0 if total is 0", async () => {
    const result = await calculateMonthlyIncentive({
      total: 0,
      userId: "123",
      month: 5,
      year: 2023,
    });
    expect(result).toBe(0);
  });

  test("should return 0 if no matching slab found (below minimum slab)", async () => {
    Incentive.find.mockImplementation(() => ({
      limit: jest.fn().mockReturnThis(),
      sort: jest.fn().mockResolvedValue([]), // Ensure it returns an array
    }));

    const result = await calculateMonthlyIncentive({
      total: 15000,
      userId: "123",
      month: 5,
      year: 2023,
    });
    expect(result).toBe(0);
  });

  test("should calculate incentive for a slab without quarterly/annual incentives", async () => {
    Incentive.find.mockImplementation(() => ({
      limit: jest.fn().mockReturnThis(),
      sort: jest.fn().mockResolvedValue([]),
    }));

    const result = await calculateMonthlyIncentive({
      total: 25000,
      userId: "123",
      month: 5,
      year: 2023,
    });
    expect(result).toBe((25000 * 15) / 100); // 15% incentive
  });

  test("should apply quarterly incentive for 120000 slab if consistent for 3 months", async () => {
    Incentive.find.mockImplementation(() => ({
      limit: jest.fn().mockReturnThis(),
      sort: jest.fn().mockResolvedValue([
        { totalRevenue: 125000, month: 4, year: 2023 },
        { totalRevenue: 125000, month: 3, year: 2023 },
      ]),
    }));

    const result = await calculateMonthlyIncentive({
      total: 125000,
      userId: "123",
      month: 5,
      year: 2023,
    });
    expect(result).toBe((125000 * (35 + 2)) / 100); // Base 35% + 2% quarterly
  });

  test("should apply annual incentive for 120000 slab if consistent for 12 months", async () => {
    Incentive.find.mockImplementation(() => ({
      limit: jest.fn().mockReturnThis(),
      sort: jest.fn().mockResolvedValue(
        new Array(11).fill({ totalRevenue: 125000, month: 5, year: 2023 }) // 11 months of data
      ),
    }));

    const result = await calculateMonthlyIncentive({
      total: 125000,
      userId: "123",
      month: 5,
      year: 2023,
    });
    expect(result).toBe((125000 * (35 + 2)) / 100); // Base 35% + 2% annual
  });

  test("should not apply quarterly incentive if revenue is inconsistent", async () => {
    Incentive.find.mockImplementation(() => ({
      limit: jest.fn().mockReturnThis(),
      sort: jest.fn().mockResolvedValue([
        { totalRevenue: 125000, month: 4, year: 2023 },
        { totalRevenue: 100000, month: 3, year: 2023 }, // Falls into a lower slab
      ]),
    }));

    const result = await calculateMonthlyIncentive({
      total: 125000,
      userId: "123",
      month: 5,
      year: 2023,
    });
    expect(result).toBe((125000 * 35) / 100); // Only base 35% applied, no quarterly bonus
  });

  test("should handle edge case where incentive is right at the boundary", async () => {
    Incentive.find.mockImplementation(() => ({
      limit: jest.fn().mockReturnThis(),
      sort: jest.fn().mockResolvedValue([
        { totalRevenue: 119999, month: 4, year: 2023 }, // Just below boundary
        { totalRevenue: 119999, month: 3, year: 2023 },
      ]),
    }));

    const result = await calculateMonthlyIncentive({
      total: 120000,
      userId: "123",
      month: 5,
      year: 2023,
    });
    expect(result).toBe((120000 * 35) / 100); // Moves to next slab (35%)
  });
});
