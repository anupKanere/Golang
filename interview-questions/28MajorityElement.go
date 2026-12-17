/*
Leetcode question no 169 : Majority Element
Given an array nums of size n, return the majority element.
The majority element is the element that appears more than ⌊n / 2⌋ times. You may assume that the majority element always exists in the array.

Example 1:
Input: nums = [3,2,3]
Output: 3

Example 2:
Input: nums = [2,2,1,1,1,2,2]
Output: 2

Constraints:
n == nums.length
1 <= n <= 5 * 104
-109 <= nums[i] <= 109

The input is generated such that a majority element will exist in the array.
Follow-up: Could you solve the problem in linear time and in O(1) space?
*/
package main

import "fmt"

func majorityElement(nums []int) int {

	requiredLen := len(nums) / 2
	fmt.Println(requiredLen)

	counterMap := make(map[int]int)
	for _, val := range nums {
		counterMap[val]++
		mapVal, ok := counterMap[val]
		fmt.Println(ok, val)
		if ok && mapVal > requiredLen {
			return val
		}
	}

	return 0
}

func majorityElementOptimised(nums []int) int {

	candidate := 0
	counter := 0

	for _, num := range nums {
		if counter == 0 {
			candidate = num
		}

		if num == candidate {
			counter++
		} else {
			counter--
		}
	}
	return candidate
}
