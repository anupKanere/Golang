package main

/*
Leetcode question no 75: Sort Colors
You are given an array nums with n objects colored red, white, or blue, sort them in-place so that objects of the same color are adjacent, with the colors in the order red, white, and blue.
We will use the integers 0, 1, and 2 to represent the color red, white, and blue, respectively.
You must solve this problem without using the library's sort function.

Example 1:
Input: nums = [2,0,2,1,1,0]
Output: [0,0,1,1,2,2]
Explanation:
The array has two 0s, two 1s, and two 2s. Sorting them in-place places all 0s first, then all 1s, then all 2s.

Example 2:
Input: nums = [2,0,1]
Output: [0,1,2]
Explanation:
The array has one each of 0, 1, and 2, arranged in-place in the order 0, 1, 2.

Constraints:
n == nums.length
1 <= n <= 300
nums[i] is either 0, 1, or 2.

*/

// Using Dutch National flag algorithm in this question
// The idea is to maintain three regions:
// - 0 → Move to the beginning.
// - 1 → Keep in the middle.
// - 2 → Move to the end.
func sortColors(nums []int) []int {

	low := 0
	mid := 0
	high := len(nums) - 1

	for mid <= high {
		switch nums[mid] {
		case 0:
			//swap low with mid and increment low and mid
			nums[low], nums[mid] = nums[mid], nums[low]
			low++
			mid++
		case 1:
			//increment the mid
			mid++
		case 2:
			// swap mid with high and decrement high
			nums[mid], nums[high] = nums[high], nums[mid]
			high--
		}
	}

	return nums
}
