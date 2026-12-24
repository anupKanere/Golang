package main

/*
Leetcode question no 287. Find the Duplicate Number

*/

func findDuplicate(nums []int) int {
	fast := nums[0]
	slow := nums[0]

	for {
		slow = nums[slow]
		fast = nums[nums[fast]]

		if slow == fast {
			break
		}
	}

	slow = nums[0]

	for slow != fast {
		slow = nums[slow]
		fast = nums[fast]
	}

	return slow
}
