package main

import "sort"

/*
Leetcode question no : FourSum
*/

func fourSum(nums []int, target int) [][]int {
	result := make([][]int, 0)
	sort.Ints(nums)
	n := len(nums)
	for i := 0; i < n-3; i++ {
		if i > 0 && nums[i] == nums[i-1] {
			continue
		}
		for j := i + 1; j < n-2; {
			k, l := j+1, n-1
			for k < l {
				sum := nums[i] + nums[j] + nums[k] + nums[l]
				if sum < target {
					k++
				} else if sum > target {
					l--
				} else {
					result = append(result, []int{nums[i], nums[j], nums[k], nums[l]})
					k++
					l--
					for k < l && nums[k] == nums[k-1] {
						k++
					}
				}

			}
			j++
			for j < n-2 && nums[j] == nums[j-1] {
				j++
			}
		}
	}

	return result
}
