/*
Leetcode question no 11: Container with most water
*/
package main

func maxArea(height []int) int {

	maxWater := 0
	start := 0
	end := len(height) - 1

	for start < end {

		minHeight := min(height[start], height[end])
		width := end - start
		currWaterArea := minHeight * width
		maxWater = max(currWaterArea, maxWater)

		if height[start] < height[end] {
			start++
		} else {
			end--
		}
	}

	return maxWater
}
