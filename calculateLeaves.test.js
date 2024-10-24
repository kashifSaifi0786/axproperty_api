// const mongoose = require("mongoose");
// const { MongoMemoryServer } = require("mongodb-memory-server");
// const dayjs = require("dayjs");
// const User = require("./model/user"); // Replace with the correct path to your User model
// const { calculateLeaves } = require("./controllers/common"); // Update this path

// let mongoServer;

// beforeAll(async () => {
//   mongoServer = await MongoMemoryServer.create();
//   const uri = mongoServer.getUri();
//   await mongoose.connect(uri);
// });

// afterAll(async () => {
//   await mongoose.disconnect();
//   await mongoServer.stop();
// });

// describe("calculateLeaves function", () => {
//   it("should calculate leaves after probation and deduct advance leaves", async () => {
//     // Create a test user
//     const user = await User.create({
//       name: "John Doe",
//       dateOfJoining: dayjs().subtract(7, "month").toDate(), // Joining date 7 months ago
//       totalLeaves: 0,
//       usedLeaves: 0,
//       advanceLeaves: 5, // 5 advance leaves credited
//       role: "employee",
//     });

//     // Run the calculateLeaves function for this user
//     const result = await calculateLeaves(user);

//     // Fetch the updated user
//     const updatedUser = await User.findById(user._id);

//     // Assertions
//     expect(result.message).toBe("Leaves updated successfully");
//     expect(updatedUser.totalLeaves).toBeGreaterThan(0); // Leaves should be accrued
//     expect(updatedUser.advanceLeaves).toBe(0); // Advance leaves should be deducted
//   });

//   it("should reset leaves annually", async () => {
//     // Create a test user whose leaves should reset
//     const user = await User.create({
//       name: "Jane Doe",
//       dateOfJoining: dayjs().subtract(18, "months").toDate(), // Joined 18 months ago
//       totalLeaves: 30, // Already has some leaves
//       usedLeaves: 10, // Used some leaves
//       advanceLeaves: 0,
//       lastLeaveCredit: dayjs().subtract(1, "year").toDate(), // Last reset was exactly a year ago
//       role: "agent",
//     });

//     // Run the calculateLeaves function for this user
//     const result = await calculateLeaves(user);

//     // Fetch the updated user
//     const updatedUser = await User.findById(user._id);

//     // Assertions
//     expect(result.message).toBe("Leaves updated successfully");
//     expect(updatedUser.totalLeaves).toBe(0); // Leaves should be reset
//     expect(updatedUser.usedLeaves).toBe(0); // Used leaves should be reset
//   });

//   it("should not accrue leaves for employees still under probation", async () => {
//     // Create a test user who is still under probation
//     const user = await User.create({
//       name: "Probation User",
//       dateOfJoining: dayjs().subtract(3, "month").toDate(), // Joined 3 months ago (still under probation)
//       totalLeaves: 0,
//       advanceLeaves: 0,
//       role: "agent",
//     });

//     // Run the calculateLeaves function for this user
//     const result = await calculateLeaves(user);

//     // Assertions
//     expect(result.message).toBe("Employee is still under probation");
//   });
// });
const mongoose = require("mongoose");
const { calculateLeaves } = require("./controllers/common"); // Update the path to your actual function
const { dayjs } = require("./utils/commonMethod");
const User = require("./model/user"); // Import the User model

jest.setTimeout(15000); // Set timeout to 15 seconds

jest.mock("./model/user", () => ({
  findById: jest.fn(),
  prototype: {
    save: jest.fn(),
  },
}));

// describe("calculateLeaves function", () => {
//   beforeEach(() => {
//     jest.clearAllMocks(); // Clear mocks before each test
//   });

//   // Test Case 1: Employee within probation period (Joined 3 months ago)
//   it("should not accrue leaves for employees still under probation", async () => {
//     const userId = new mongoose.Types.ObjectId();

//     const mockUser = {
//       _id: userId,
//       name: "Probation User",
//       dateOfJoining: dayjs().subtract(3, "month").toDate(), // Joined exactly 3 months ago
//       advanceLeaves: 0,
//       totalLeaves: 0,
//       usedLeaves: 0,
//       save: jest.fn().mockResolvedValueOnce(true),
//     };

//     User.findById.mockResolvedValueOnce(mockUser);

//     const result = await calculateLeaves(userId);

//     expect(result.message).toBe("Employee is still under probation");
//     expect(mockUser.totalLeaves).toBe(0); // No leaves accrued
//   });

//   // Test Case 2: Employee just completed probation (Joined 6 months ago today)
//   it("should accrue leaves for employee who just completed probation", async () => {
//     const userId = new mongoose.Types.ObjectId();

//     const mockUser = {
//       _id: userId,
//       name: "New Probation Ended User",
//       dateOfJoining: dayjs().subtract(6, "month").toDate(), // Joined exactly 6 months ago today
//       totalLeaves: 0,
//       usedLeaves: 0,
//       advanceLeaves: 0,
//       lastAccrualDate: null, // No prior accruals
//       save: jest.fn().mockResolvedValueOnce(true),
//     };

//     User.findById.mockResolvedValueOnce(mockUser);

//     const result = await calculateLeaves(userId);

//     expect(result.message).toBe("Leaves updated successfully");
//     expect(mockUser.totalLeaves).toBe(2.5); // Accrue 2.5 leaves for the first month after probation
//   });

//   // Test Case 3: Employee completed probation 6 months ago, with prior accruals (accrued 6 months' worth of leaves)
//   it("should calculate accrued leaves for employee who completed probation 6 months ago", async () => {
//     const userId = new mongoose.Types.ObjectId();

//     const mockUser = {
//       _id: userId,
//       name: "Post-Probation User",
//       dateOfJoining: dayjs().subtract(12, "month").toDate(), // Joined 1 year ago, probation ended 6 months ago
//       totalLeaves: 0,
//       usedLeaves: 0,
//       advanceLeaves: 0,
//       lastAccrualDate: dayjs().subtract(1, "year").toDate(), // Last accrual happened 1 year ago
//       save: jest.fn().mockResolvedValueOnce(true),
//     };

//     User.findById.mockResolvedValueOnce(mockUser);

//     const result = await calculateLeaves(userId);

//     expect(result.message).toBe("Leaves updated successfully");
//     const expectedAccruedLeaves = 6 * 2.5; // 6 months * 2.5 leaves/month
//     expect(mockUser.totalLeaves).toBe(expectedAccruedLeaves); // Expect 15 days of leaves
//   });

//   // Test Case 4: Employee with advance leaves (advance leaves deducted from accrued leaves)
//   it("should deduct advance leaves from accrued leaves", async () => {
//     const userId = new mongoose.Types.ObjectId();

//     const mockUser = {
//       _id: userId,
//       name: "Advance Leave User",
//       dateOfJoining: dayjs().subtract(12, "month").toDate(), // Joined 1 year ago, probation ended 6 months ago
//       totalLeaves: 0,
//       usedLeaves: 0,
//       advanceLeaves: 10, // Employee has 10 advance leaves
//       lastAccrualDate: dayjs().subtract(1, "year").toDate(), // Last accrual happened 1 year ago
//       save: jest.fn().mockResolvedValueOnce(true),
//     };

//     User.findById.mockResolvedValueOnce(mockUser);

//     const result = await calculateLeaves(userId);

//     expect(result.message).toBe("Leaves updated successfully");
//     const expectedAccruedLeaves = 6 * 2.5 - 10; // 15 days accrued, deduct 10 advance leaves
//     expect(mockUser.totalLeaves).toBe(expectedAccruedLeaves); // Should be 5 days of leaves
//     expect(mockUser.advanceLeaves).toBe(0); // All advance leaves should be deducted
//   });

//   // Test Case 5: Employee whose leaves are reset annually (1 year after probation completion)
//   it("should reset leaves for employee on probation anniversary", async () => {
//     const userId = new mongoose.Types.ObjectId();

//     const mockUser = {
//       _id: userId,
//       name: "Annual Reset User",
//       dateOfJoining: dayjs().subtract(18, "month").toDate(), // Joined 18 months ago, probation ended a year ago
//       totalLeaves: 30, // Employee has 30 leaves accrued
//       usedLeaves: 15, // Used 15 of those leaves
//       advanceLeaves: 0,
//       lastResetDate: null, // No prior reset
//       save: jest.fn().mockResolvedValueOnce(true),
//     };

//     User.findById.mockResolvedValueOnce(mockUser);

//     const result = await calculateLeaves(userId);

//     expect(result.message).toBe(
//       "Leaves updated successfully with annual reset."
//     );
//     expect(mockUser.totalLeaves).toBe(0); // Leaves should reset to 0
//     expect(mockUser.usedLeaves).toBe(0); // Used leaves should also reset to 0
//   });

//   // Test Case 6: Employee with advance leaves and annual reset
//   it("should reset leaves and keep advance leaves for employee on probation anniversary", async () => {
//     const userId = new mongoose.Types.ObjectId();

//     const mockUser = {
//       _id: userId,
//       name: "Reset with Advance Leaves User",
//       dateOfJoining: dayjs().subtract(18, "month").toDate(), // Completed probation 1 year ago today
//       advanceLeaves: 5, // Has 5 advance leaves
//       totalLeaves: 30, // Already has leaves
//       usedLeaves: 15, // Used some leaves
//       lastResetDate: null, // No prior reset
//       save: jest.fn().mockResolvedValueOnce(true),
//     };

//     User.findById.mockResolvedValueOnce(mockUser);

//     const result = await calculateLeaves(userId);

//     expect(result.message).toBe(
//       "Leaves updated successfully with annual reset."
//     );
//     expect(mockUser.totalLeaves).toBe(0); // Leaves should be reset
//     expect(mockUser.usedLeaves).toBe(0); // Used leaves should be reset
//     expect(mockUser.advanceLeaves).toBe(5); // Advance leaves should still be present
//   });

//   // Test Case 7: No accrual or reset if leaves are already up to date
//   it("should not accrue leaves if last accrual was in the current month", async () => {
//     const userId = new mongoose.Types.ObjectId();

//     const mockUser = {
//       _id: userId,
//       name: "Up to Date User",
//       dateOfJoining: dayjs().subtract(19, "month").toDate(), // Joined 18 months ago, probation ended 1 year ago
//       totalLeaves: 10,
//       usedLeaves: 2,
//       advanceLeaves: 0,
//       lastAccrualDate: dayjs().subtract(5, "days").toDate(), // Already accrued leaves this month
//       save: jest.fn().mockResolvedValueOnce(true),
//     };

//     User.findById.mockResolvedValueOnce(mockUser);

//     const result = await calculateLeaves(userId);

//     expect(result.message).toBe("No leaves accrued, already up to date.");
//     expect(mockUser.totalLeaves).toBe(10); // Leaves should remain the same
//   });
// });

describe("calculateLeaves function", () => {
  beforeEach(() => {
    jest.clearAllMocks(); // Clear mocks before each test
  });

  // Test Case 1: Employee within probation period (no leaves accrue)
  it("should not accrue leaves for employees still under probation", async () => {
    const userId = new mongoose.Types.ObjectId();
    const mockUser = {
      _id: userId,
      dateOfJoining: dayjs().subtract(3, "month").toDate(), // Joined 3 months ago
      totalLeaves: 0,
      usedLeaves: 0,
      lastAccrualDate: null,
      save: jest.fn().mockResolvedValue(true),
    };

    User.findById.mockResolvedValue(mockUser);

    const result = await calculateLeaves(userId);
    expect(result.message).toBe("Employee is still under probation");
    expect(mockUser.totalLeaves).toBe(0);
  });

  // Test Case 2: Accrue leaves on the 1st of the month after probation ends
  it("should accrue leaves on the 1st of the month after probation ends", async () => {
    const userId = new mongoose.Types.ObjectId();
    const mockUser = {
      _id: userId,
      dateOfJoining: dayjs().subtract(8, "month").toDate(), // Probation ended 2 months ago
      totalLeaves: 2.5,
      usedLeaves: 0,
      advanceLeaves: 0,
      lastAccrualDate: dayjs().subtract(1, "month").toDate(),
      save: jest.fn().mockResolvedValue(true),
    };

    User.findById.mockResolvedValue(mockUser);

    const result = await calculateLeaves(userId);
    expect(result.message).toBe("Leaves accrued successfully.");
    expect(mockUser.totalLeaves).toBe(5); // Accrue an additional 2.5 leaves
  });

  // Test Case 3: Do not accrue if leaves are already accrued this month
  it("should not accrue leaves if already accrued this month", async () => {
    const userId = new mongoose.Types.ObjectId();
    const mockUser = {
      _id: userId,
      dateOfJoining: dayjs().subtract(8, "month").toDate(),
      totalLeaves: 5,
      usedLeaves: 0,
      lastAccrualDate: dayjs().startOf("month").toDate(), // Already accrued this month
      save: jest.fn().mockResolvedValue(true),
    };

    User.findById.mockResolvedValue(mockUser);

    const result = await calculateLeaves(userId);
    expect(result.message).toBe("No leaves accrued, already up to date.");
    expect(mockUser.totalLeaves).toBe(5);
  });

  // Test Case 4: Annual reset on the joining anniversary
  it("should reset leaves on the joining anniversary", async () => {
    const userId = new mongoose.Types.ObjectId();
    const mockUser = {
      _id: userId,
      dateOfJoining: dayjs().subtract(1, "year").startOf("day").toDate(), // Joined exactly 1 year ago
      totalLeaves: 25,
      usedLeaves: 10,
      lastAccrualDate: dayjs().subtract(1, "month").toDate(),
      lastResetDate: null,
      save: jest.fn().mockResolvedValue(true),
    };

    User.findById.mockResolvedValue(mockUser);

    const result = await calculateLeaves(userId);
    expect(result.message).toBe("Leaves reset for new cycle.");
    expect(mockUser.totalLeaves).toBe(2.5); // Reset leaves to 2.5
    expect(mockUser.usedLeaves).toBe(0); // Reset used leaves to 0
  });

  // Test Case 5: Accrue leaves for missed months if function didn’t run
  it("should accrue leaves for missed months if function didn't run", async () => {
    const userId = new mongoose.Types.ObjectId();
    const mockUser = {
      _id: userId,
      dateOfJoining: dayjs().subtract(11, "month").toDate(), // Joined 1 year ago
      totalLeaves: 10,
      usedLeaves: 0,
      lastAccrualDate: dayjs().subtract(3, "month").toDate(), // Last accrual 3 months ago
      save: jest.fn().mockResolvedValue(true),
    };

    User.findById.mockResolvedValue(mockUser);

    const result = await calculateLeaves(userId);
    expect(result.message).toBe("7.5 leaves accrued for missed months.");
    expect(mockUser.totalLeaves).toBe(17.5); // Accrue for 3 months (2.5 * 3)
  });

  // Test Case 6: Deduct `usedAdvanceLeaves` from accrued leaves
  it("should deduct usedAdvanceLeaves from accrued leaves", async () => {
    const userId = new mongoose.Types.ObjectId();
    const mockUser = {
      _id: userId,
      dateOfJoining: dayjs().set("month", 11).set("year", 2023).toDate(),
      //   dateOfJoining: dayjs().subtract(7, "month").toDate(),
      totalLeaves: 0,
      usedLeaves: 0,
      advanceLeaves: 5, // Employee has 5 advance leaves
      usedAdvanceLeaves: 2.5, // Employee used 2.5 advance leaves
      lastAccrualDate: dayjs().subtract(1, "month").toDate(),
      save: jest.fn().mockResolvedValue(true),
    };

    User.findById.mockResolvedValue(mockUser);

    const result = await calculateLeaves(userId);
    expect(result.message).toBe(
      "Leaves accrued successfully and advance leaves deducted."
    );
    expect(mockUser.totalLeaves).toBe(0); // Accrue 2.5, but deduct 2.5 usedAdvanceLeaves
    expect(mockUser.advanceLeaves).toBe(2.5); // Advance leaves reduced to 2.5
  });

  // Test Case 7: Do not deduct `usedAdvanceLeaves` if no leaves are accrued
  it("should not deduct usedAdvanceLeaves if no leaves are accrued", async () => {
    const userId = new mongoose.Types.ObjectId();
    const mockUser = {
      _id: userId,
      dateOfJoining: dayjs().subtract(8, "month").toDate(),
      totalLeaves: 0,
      usedLeaves: 0,
      advanceLeaves: 5,
      usedAdvanceLeaves: 0, // No usedAdvanceLeaves
      lastAccrualDate: dayjs().startOf("month").toDate(), // Already accrued this month
      save: jest.fn().mockResolvedValue(true),
    };

    User.findById.mockResolvedValue(mockUser);

    const result = await calculateLeaves(userId);
    expect(result.message).toBe("No leaves accrued, already up to date.");
    expect(mockUser.advanceLeaves).toBe(5); // Advance leaves remain unchanged since usedAdvanceLeaves is 0
  });
});
