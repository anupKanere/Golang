package main

import "fmt"

func nextPermutation(nums []int) {

	n := len(nums)

	// find the pivot element
	i := n - 2

	for i >= 0 && nums[i] >= nums[i+1] {
		i--
	}

	// find the next greater element and swap with pivot element
	if i >= 0 {
		j := n - 1

		for nums[j] <= nums[i] {
			j--
		}

		nums[i], nums[j] = nums[j], nums[i]
	}

	// Reverse all the elements after the pivot
	start, end := i+1, n-1

	for start < end {
		nums[start], nums[end] = nums[end], nums[start]
		start++
		end--
	}

	fmt.Println(nums)

}