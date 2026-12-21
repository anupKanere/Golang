package main

/*
Leetcode Question no 56.Merge Intervals
*/

import (
	"sort"
)

func merge(intervals [][]int) [][]int {

	if len(intervals) <= 1 {
		return intervals
	}

	result := [][]int{intervals[0]}

	sort.Slice(intervals, func(i int, j int) bool {
		return intervals[i][0] < intervals[j][0]
	})

	rows := len(intervals)

	for i := 1; i < rows; i++ {
		curr := intervals[i]
		last := result[len(result)-1]

		if curr[0] <= last[1] {
			last[1] = max(last[1], curr[1])
		} else {
			result = append(result, curr)
		}

	}

	return result

}
